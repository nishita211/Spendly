from datetime import date, datetime, timedelta, timezone
import hashlib
import json
import os
from typing import Any, Dict, List, Optional
import urllib.error
import urllib.request

from .. import schemas

SUPPORTED_INDIAN_BANKS = [
    {"fipId": "HDFC-FIP", "bankName": "HDFC Bank", "aaSupport": "Finvu / OneMoney / CAMS"},
    {"fipId": "ICICI-FIP", "bankName": "ICICI Bank", "aaSupport": "Finvu / OneMoney / CAMS"},
    {"fipId": "AXIS-FIP", "bankName": "Axis Bank", "aaSupport": "Finvu / OneMoney / CAMS"},
    {"fipId": "AUSFB-FIP", "bankName": "AU Small Finance Bank", "aaSupport": "Finvu / OneMoney"},
    {"fipId": "SBI-FIP", "bankName": "State Bank of India (SBI)", "aaSupport": "Finvu / OneMoney / CAMS"},
    {"fipId": "KOTAK-FIP", "bankName": "Kotak Mahindra Bank", "aaSupport": "Finvu / OneMoney / CAMS"},
    {"fipId": "YESB-FIP", "bankName": "Yes Bank", "aaSupport": "Finvu / OneMoney"},
    {"fipId": "INDUS-FIP", "bankName": "IndusInd Bank", "aaSupport": "Finvu / OneMoney"},
]


def get_aa_runtime_config() -> Dict[str, Any]:
    provider = os.getenv("AA_PROVIDER", "sandbox").strip().lower()
    client_id = os.getenv("SETU_CLIENT_ID", "").strip()
    client_secret = os.getenv("SETU_CLIENT_SECRET", "").strip()
    product_id = os.getenv("SETU_PRODUCT_INSTANCE_ID", "").strip()
    base_url = os.getenv(
        "SETU_BASE_URL", "https://fiu-sandbox.setu.co/v2"
    ).strip().rstrip("/")

    live_configured = (
        provider == "setu"
        and bool(client_id)
        and bool(client_secret)
        and bool(product_id)
    )

    return {
        "mode": "setu-aa" if live_configured else "sandbox",
        "liveConfigured": live_configured,
        "providerName": "Setu RBI Account Aggregator v2"
        if live_configured
        else "Spendly RBI AA Sandbox Simulator",
        "baseUrl": base_url,
        "clientId": client_id,
        "clientSecret": client_secret,
        "productId": product_id,
    }


def _setu_request(
    method: str, path: str, body: Optional[Dict[str, Any]] = None
) -> Dict[str, Any]:
    cfg = get_aa_runtime_config()
    if not cfg["liveConfigured"]:
        raise RuntimeError("Setu AA credentials are not configured.")

    data = json.dumps(body).encode("utf-8") if body is not None else None
    req = urllib.request.Request(
        f"{cfg['baseUrl']}{path}",
        data=data,
        headers={
            "Content-Type": "application/json",
            "x-client-id": cfg["clientId"],
            "x-client-secret": cfg["clientSecret"],
            "x-product-instance-id": cfg["productId"],
        },
        method=method,
    )
    with urllib.request.urlopen(req, timeout=15) as resp:
        raw = resp.read().decode("utf-8")
        return json.loads(raw) if raw else {}


def create_aa_consent(
    bank_name: str,
    fip_id: str,
    aa_handle: str,
    duration_months: int,
) -> Dict[str, Any]:
    cfg = get_aa_runtime_config()
    today = date.today()
    expiry_date = (today + timedelta(days=30 * duration_months)).strftime("%Y-%m-%d")
    data_from = (today - timedelta(days=90)).strftime("%Y-%m-%dT00:00:00Z")
    data_to = today.strftime("%Y-%m-%dT23:59:59Z")

    mask_digits = str(
        int(hashlib.sha256(f"{fip_id}:{aa_handle}".encode()).hexdigest()[:6], 16)
        % 9000
        + 1000
    )
    account_mask = f"XXXX {mask_digits}"

    if cfg["liveConfigured"]:
        try:
            res = _setu_request(
                "POST",
                "/consents",
                {
                    "consentDuration": {"unit": "MONTH", "value": str(duration_months)},
                    "vua": aa_handle,
                    "dataRange": {"from": data_from, "to": data_to},
                    "consentTypes": ["TRANSACTIONS", "SUMMARY"],
                    "context": [{"key": "fipId", "value": fip_id}],
                },
            )
            return {
                "consent_id": res.get("id", f"setu-{mask_digits}"),
                "consent_status": str(res.get("status", "PENDING")).upper(),
                "redirect_url": res.get("url", ""),
                "account_mask": account_mask,
                "consent_expiry": expiry_date,
                "mode": "setu-aa",
            }
        except (urllib.error.URLError, TimeoutError, ValueError):
            pass

    consent_id = (
        "aa-sandbox-"
        + hashlib.sha256(
            f"{bank_name}:{aa_handle}:{datetime.now(timezone.utc).isoformat()}".encode()
        ).hexdigest()[:10]
    )
    return {
        "consent_id": consent_id,
        "consent_status": "PENDING",
        "redirect_url": "",
        "account_mask": account_mask,
        "consent_expiry": expiry_date,
        "mode": "sandbox",
    }


def check_aa_consent_status(consent_id: str, mode: str) -> str:
    """Queries Setu AA v2 consent status when live credentials are configured."""
    if mode == "setu-aa" and get_aa_runtime_config()["liveConfigured"]:
        try:
            res = _setu_request("GET", f"/consents/{consent_id}")
            status_val = str(res.get("status", "PENDING")).upper()
            if status_val in ("ACTIVE", "APPROVED"):
                return "ACTIVE"
            if status_val in ("PAUSED", "REVOKED", "REJECTED", "EXPIRED"):
                return status_val
            return "PENDING"
        except (urllib.error.URLError, TimeoutError, ValueError):
            return "PENDING"
    return "ACTIVE"


def fetch_aa_transactions(
    bank_name: str,
    fip_id: str,
    aa_handle: str,
    consent_id: str,
    mode: str,
) -> List[schemas.TransactionCreate]:
    """
    Fetches read-only bank statement transactions for an approved AA consent.
    In Setu mode, pulls FI session data; in Sandbox mode, generates deterministic
    bank-specific transactions so repeated syncs never duplicate records.
    """
    if mode == "setu-aa" and get_aa_runtime_config()["liveConfigured"]:
        try:
            session_res = _setu_request(
                "POST",
                "/sessions",
                {
                    "consentId": consent_id,
                    "dataRange": {
                        "from": (date.today() - timedelta(days=30)).strftime(
                            "%Y-%m-%dT00:00:00Z"
                        ),
                        "to": date.today().strftime("%Y-%m-%dT23:59:59Z"),
                    },
                    "format": "json",
                },
            )
            session_id = session_res.get("id")
            if session_id:
                fi_res = _setu_request("GET", f"/sessions/{session_id}")
                parsed: List[schemas.TransactionCreate] = []
                for fip_block in fi_res.get("payload", []):
                    for tx in fip_block.get("data", {}).get("transactions", []):
                        amt = abs(float(tx.get("amount", 0)))
                        if amt <= 0:
                            continue
                        tx_type = (
                            "income"
                            if str(tx.get("type", "")).upper() == "CREDIT"
                            else "expense"
                        )
                        parsed.append(
                            schemas.TransactionCreate(
                                title=str(tx.get("narration") or bank_name)[:140],
                                amount=round(amt, 2),
                                type=tx_type,
                                category="Salary" if tx_type == "income" else "Other",
                                date=str(tx.get("valueDate") or date.today().isoformat())[:10],
                                paymentMethod="Bank Transfer",
                                description=f"Synced via {bank_name} (AA)",
                            )
                        )
                if parsed:
                    return parsed
        except (urllib.error.URLError, TimeoutError, ValueError):
            pass

    # Sandbox deterministic transactions per bank (simulates FIU fetch safely)
    today = date.today()
    d = lambda offset: (today - timedelta(days=offset)).strftime("%Y-%m-%d")

    bank_templates = [
        ("UPI / Zomato Online", 485.0, "expense", "Food", d(1), "UPI"),
        ("IMPS / Client Payout", 15000.0, "income", "Freelance", d(3), "Bank Transfer"),
        ("UPI / Uber India", 230.0, "expense", "Transport", d(2), "UPI"),
        ("ACH / Electricity Utility", 1420.0, "expense", "Bills", d(4), "Bank Transfer"),
        ("POS / Reliance Smart", 1180.5, "expense", "Shopping", d(5), "Debit Card"),
    ]

    results: List[schemas.TransactionCreate] = []
    for idx, (title, amt, tx_type, cat, tx_date, method) in enumerate(bank_templates):
        results.append(
            schemas.TransactionCreate(
                id=f"aa-{fip_id.lower()}-{idx}-{tx_date}",
                title=f"{title} ({bank_name})",
                amount=amt,
                type=tx_type,
                category=cat,
                date=tx_date,
                paymentMethod=method,
                description=f"Auto-synced via {bank_name} Account Aggregator ({aa_handle})",
            )
        )
    return results
