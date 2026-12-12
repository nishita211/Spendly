from datetime import datetime, timezone
from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from .. import crud, models, schemas
from ..database import get_db
from ..services.account_aggregator import (
    SUPPORTED_INDIAN_BANKS,
    check_aa_consent_status,
    create_aa_consent,
    fetch_aa_transactions,
    get_aa_runtime_config,
)
from ..services.auth import get_current_user

router = APIRouter(prefix="/api/bank-sync", tags=["Account Aggregator Bank Sync"])


@router.get("/banks")
def list_supported_banks(
    current_user: models.User = Depends(get_current_user),
):
    cfg = get_aa_runtime_config()
    return {
        "mode": cfg["mode"],
        "providerName": cfg["providerName"],
        "banks": SUPPORTED_INDIAN_BANKS,
    }


@router.get("/connections", response_model=List[schemas.BankConnectionOut])
def list_connections(
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return crud.get_bank_connections(db=db, user_id=current_user.id)


@router.post(
    "/consents",
    response_model=schemas.BankConnectionOut,
    status_code=status.HTTP_201_CREATED,
)
def initiate_consent(
    payload: schemas.BankConsentCreateRequest,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    consent_info = create_aa_consent(
        bank_name=payload.bankName,
        fip_id=payload.fipId,
        aa_handle=payload.aaHandle,
        duration_months=payload.durationMonths,
    )
    return crud.create_bank_connection(
        db=db,
        user_id=current_user.id,
        bank_name=payload.bankName,
        fip_id=payload.fipId,
        aa_handle=payload.aaHandle,
        consent_id=consent_info["consent_id"],
        consent_status=consent_info["consent_status"],
        account_mask=consent_info["account_mask"],
        consent_expiry=consent_info["consent_expiry"],
        mode=consent_info["mode"],
        redirect_url=consent_info["redirect_url"],
    )


@router.post(
    "/consents/{conn_id}/approve",
    response_model=schemas.BankConnectionOut,
)
def approve_consent(
    conn_id: str,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    conn = crud.get_bank_connection_by_id(db, conn_id, current_user.id)
    if conn is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Bank connection not found.",
        )

    if conn.mode == "setu-aa":
        conn.consent_status = check_aa_consent_status(conn.consent_id, conn.mode)
    else:
        conn.consent_status = "ACTIVE"
    db.commit()
    db.refresh(conn)
    return conn


@router.post("/connections/{conn_id}/toggle", response_model=schemas.BankConnectionOut)
def toggle_consent_pause(
    conn_id: str,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    conn = crud.get_bank_connection_by_id(db, conn_id, current_user.id)
    if conn is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Bank connection not found.",
        )
    if conn.consent_status == "PENDING":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Approve consent before pausing or resuming.",
        )

    conn.consent_status = (
        "PAUSED" if conn.consent_status == "ACTIVE" else "ACTIVE"
    )
    db.commit()
    db.refresh(conn)
    return conn


@router.post("/connections/{conn_id}/sync")
def sync_bank_transactions(
    conn_id: str,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    conn = crud.get_bank_connection_by_id(db, conn_id, current_user.id)
    if conn is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Bank connection not found.",
        )
    if conn.consent_status != "ACTIVE":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Consent is {conn.consent_status}. Approve or resume consent before syncing.",
        )

    fetched = fetch_aa_transactions(
        bank_name=conn.bank_name,
        fip_id=conn.fip_id,
        aa_handle=conn.aa_handle,
        consent_id=conn.consent_id,
        mode=conn.mode,
    )

    existing_rows = crud.get_transactions(db, user_id=current_user.id)
    existing_keys = {
        f"{r.date}|{r.type}|{round(float(r.amount), 2)}|{r.title.strip().lower()}"
        for r in existing_rows
    }

    new_items = []
    skipped = 0
    for item in fetched:
        key = f"{item.date}|{item.type}|{round(float(item.amount), 2)}|{item.title.strip().lower()}"
        if key in existing_keys:
            skipped += 1
        else:
            existing_keys.add(key)
            new_items.append(item)

    saved_rows = (
        crud.bulk_create_transactions(db, new_items, user_id=current_user.id)
        if new_items
        else []
    )

    conn.last_synced_at = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
    db.commit()
    db.refresh(conn)

    return {
        "addedCount": len(saved_rows),
        "skippedDuplicates": skipped,
        "connection": schemas.BankConnectionOut.model_validate(conn),
        "transactions": [
            schemas.TransactionOut.model_validate(row) for row in saved_rows
        ],
    }


@router.delete("/connections/{conn_id}", status_code=status.HTTP_204_NO_CONTENT)
def revoke_connection(
    conn_id: str,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    deleted = crud.delete_bank_connection(db, conn_id, current_user.id)
    if not deleted:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Bank connection not found.",
        )
    return None


@router.post("/webhook", status_code=status.HTTP_200_OK)
def receive_setu_webhook(
    payload: dict,
    db: Session = Depends(get_db),
):
    """Receives Setu AA consent status notifications (ACTIVE / PAUSED / REVOKED)."""
    consent_id = str(payload.get("consentId") or payload.get("id") or "").strip()
    new_status = str(
        payload.get("data", {}).get("status") or payload.get("status") or ""
    ).upper()

    if consent_id and new_status in ("ACTIVE", "PAUSED", "REVOKED", "EXPIRED"):
        conn = (
            db.query(models.BankConnection)
            .filter(models.BankConnection.consent_id == consent_id)
            .first()
        )
        if conn is not None:
            conn.consent_status = new_status
            db.commit()
            return {"ok": True, "updated": True}

    return {"ok": True, "updated": False}
