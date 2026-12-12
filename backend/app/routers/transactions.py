from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from .. import crud, models, schemas
from ..database import get_db
from ..services.auth import get_current_user

router = APIRouter(prefix="/api/transactions", tags=["Transactions"])


@router.get("", response_model=List[schemas.TransactionOut])
def list_transactions(
    type: Optional[str] = Query(default=None),
    category: Optional[str] = Query(default=None),
    month: Optional[str] = Query(default=None, pattern=r"^\d{4}-\d{2}$"),
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return crud.get_transactions(
        db=db,
        user_id=current_user.id,
        tx_type=type,
        category=category,
        month=month,
    )


@router.post(
    "",
    response_model=schemas.TransactionOut,
    status_code=status.HTTP_201_CREATED,
)
def add_transaction(
    payload: schemas.TransactionCreate,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return crud.create_transaction(
        db=db, payload=payload, user_id=current_user.id
    )


@router.post(
    "/bulk",
    response_model=List[schemas.TransactionOut],
    status_code=status.HTTP_201_CREATED,
)
def import_transactions_bulk(
    payload: schemas.BulkImportRequest,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return crud.bulk_create_transactions(
        db=db, items=payload.transactions, user_id=current_user.id
    )


@router.put("/{tx_id}", response_model=schemas.TransactionOut)
def edit_transaction(
    tx_id: str,
    payload: schemas.TransactionUpdate,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    updated = crud.update_transaction(
        db=db, tx_id=tx_id, payload=payload, user_id=current_user.id
    )
    if updated is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Transaction not found.",
        )
    return updated


@router.delete("/{tx_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_transaction(
    tx_id: str,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    deleted = crud.delete_transaction(
        db=db, tx_id=tx_id, user_id=current_user.id
    )
    if not deleted:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Transaction not found.",
        )
    return None


@router.delete("", status_code=status.HTTP_200_OK)
def remove_all_transactions(
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    deleted_count = crud.clear_user_transactions(db=db, user_id=current_user.id)
    return {"deleted": deleted_count}
