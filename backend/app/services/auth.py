import base64
from collections import defaultdict
import hashlib
import hmac
import json
import os
import secrets
import time
from typing import Dict, List, Optional

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from .. import models
from ..database import get_db

TOKEN_TTL_SECONDS = 7 * 24 * 60 * 60
PBKDF2_ITERATIONS = 200_000
MAX_LOGIN_ATTEMPTS = 10
RATE_WINDOW_SECONDS = 300

_FAILED_ATTEMPTS: Dict[str, List[float]] = defaultdict(list)

bearer_scheme = HTTPBearer(auto_error=False)


def _get_auth_secret() -> bytes:
    env_secret = os.getenv("SPENDLY_AUTH_SECRET", "").strip()
    if env_secret:
        return env_secret.encode("utf-8")

    secret_file = os.path.join(
        os.path.dirname(os.path.dirname(os.path.dirname(__file__))),
        ".auth_secret",
    )
    if os.path.exists(secret_file):
        with open(secret_file, "r", encoding="utf-8") as fh:
            cached = fh.read().strip()
            if cached:
                return cached.encode("utf-8")

    generated = secrets.token_urlsafe(48)
    try:
        with open(secret_file, "w", encoding="utf-8") as fh:
            fh.write(generated)
    except OSError:
        pass
    return generated.encode("utf-8")


AUTH_SECRET = _get_auth_secret()


def hash_password(password: str) -> str:
    salt = os.urandom(16)
    digest = hashlib.pbkdf2_hmac(
        "sha256",
        password.encode("utf-8"),
        salt,
        PBKDF2_ITERATIONS,
    )
    return f"pbkdf2_sha256${PBKDF2_ITERATIONS}${salt.hex()}${digest.hex()}"


def verify_password(password: str, stored_hash: str) -> bool:
    try:
        algo, iter_str, salt_hex, digest_hex = stored_hash.split("$")
        if algo != "pbkdf2_sha256":
            return False
        iterations = int(iter_str)
        salt = bytes.fromhex(salt_hex)
        expected = bytes.fromhex(digest_hex)
    except (ValueError, TypeError):
        return False

    computed = hashlib.pbkdf2_hmac(
        "sha256",
        password.encode("utf-8"),
        salt,
        iterations,
    )
    return hmac.compare_digest(computed, expected)


def _b64url_encode(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode("ascii")


def _b64url_decode(text: str) -> bytes:
    pad = "=" * (-len(text) % 4)
    return base64.urlsafe_b64decode(text + pad)


def create_access_token(user_id: str) -> str:
    header = _b64url_encode(json.dumps({"alg": "HS256", "typ": "JWT"}).encode())
    payload = _b64url_encode(
        json.dumps(
            {
                "sub": user_id,
                "iat": int(time.time()),
                "exp": int(time.time()) + TOKEN_TTL_SECONDS,
            }
        ).encode()
    )
    signing_input = f"{header}.{payload}".encode("ascii")
    sig = _b64url_encode(
        hmac.new(AUTH_SECRET, signing_input, hashlib.sha256).digest()
    )
    return f"{header}.{payload}.{sig}"


def decode_access_token(token: str) -> Optional[str]:
    try:
        parts = token.split(".")
        if len(parts) != 3:
            return None
        header_b64, payload_b64, sig_b64 = parts
        signing_input = f"{header_b64}.{payload_b64}".encode("ascii")
        expected_sig = _b64url_encode(
            hmac.new(AUTH_SECRET, signing_input, hashlib.sha256).digest()
        )
        if not hmac.compare_digest(sig_b64, expected_sig):
            return None

        payload = json.loads(_b64url_decode(payload_b64).decode("utf-8"))
        if int(payload.get("exp", 0)) < int(time.time()):
            return None
        return str(payload.get("sub") or "") or None
    except Exception:
        return None


def check_login_rate_limit(key: str) -> None:
    now = time.time()
    recent = [t for t in _FAILED_ATTEMPTS[key] if now - t < RATE_WINDOW_SECONDS]
    _FAILED_ATTEMPTS[key] = recent
    if len(recent) >= MAX_LOGIN_ATTEMPTS:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many failed login attempts. Please wait 5 minutes and try again.",
        )


def record_failed_login(key: str) -> None:
    _FAILED_ATTEMPTS[key].append(time.time())


def clear_failed_logins(key: str) -> None:
    _FAILED_ATTEMPTS.pop(key, None)


def get_current_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> models.User:
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    user_id = decode_access_token(credentials.credentials)
    if not user_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired session token.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    user = db.query(models.User).filter(models.User.id == user_id).first()
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Account not found.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return user
