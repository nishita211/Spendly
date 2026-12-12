from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.orm import Session

from .. import crud, models, schemas
from ..database import get_db
from ..services.auth import (
    check_login_rate_limit,
    clear_failed_logins,
    create_access_token,
    get_current_user,
    hash_password,
    record_failed_login,
    verify_password,
)

router = APIRouter(prefix="/api/auth", tags=["Authentication & Profile"])


def _build_auth_response(db: Session, user: models.User) -> schemas.AuthResponse:
    pref = crud.get_or_create_preferences(db, user.id)
    token = create_access_token(user.id)
    return schemas.AuthResponse(
        token=token,
        user=schemas.UserOut.model_validate(user),
        preferences=schemas.UserPreferencesSchema.model_validate(pref),
    )


@router.post(
    "/signup",
    response_model=schemas.AuthResponse,
    status_code=status.HTTP_201_CREATED,
)
def signup(payload: schemas.SignupRequest, db: Session = Depends(get_db)):
    existing = crud.get_user_by_email(db, payload.email)
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists.",
        )

    pw_hash = hash_password(payload.password)
    user = crud.create_user_account(
        db=db,
        name=payload.name,
        email=payload.email,
        password_hash=pw_hash,
    )
    return _build_auth_response(db, user)


@router.post("/login", response_model=schemas.AuthResponse)
def login(
    payload: schemas.LoginRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    client_ip = request.client.host if request.client else "unknown"
    rate_key = f"{client_ip}:{payload.email}"
    check_login_rate_limit(rate_key)

    user = crud.get_user_by_email(db, payload.email)
    cred = crud.get_user_credential(db, user.id) if user else None

    if not user or not cred or not verify_password(payload.password, cred.password_hash):
        record_failed_login(rate_key)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )

    clear_failed_logins(rate_key)
    return _build_auth_response(db, user)


@router.post("/demo", response_model=schemas.AuthResponse)
def login_demo_account(db: Session = Depends(get_db)):
    """Signs into the local portfolio account (preserving Phase 2-8 SQLite data)."""
    user = crud.ensure_default_user(db)
    return _build_auth_response(db, user)


@router.get("/me")
def get_me(
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    pref = crud.get_or_create_preferences(db, current_user.id)
    return {
        "user": schemas.UserOut.model_validate(current_user),
        "preferences": schemas.UserPreferencesSchema.model_validate(pref),
    }


@router.put("/profile", response_model=schemas.UserOut)
def update_profile(
    payload: schemas.UserProfileUpdate,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    existing = crud.get_user_by_email(db, payload.email)
    if existing is not None and existing.id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Another account is already using that email.",
        )
    updated = crud.update_user_profile(db, current_user, payload)
    return schemas.UserOut.model_validate(updated)


@router.put("/preferences", response_model=schemas.UserPreferencesSchema)
def update_preferences(
    payload: schemas.UserPreferencesSchema,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    updated = crud.update_user_preferences(db, current_user.id, payload)
    return schemas.UserPreferencesSchema.model_validate(updated)
