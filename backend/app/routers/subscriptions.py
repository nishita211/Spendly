from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from .. import crud, models, schemas
from ..database import get_db
from ..services.auth import get_current_user

router = APIRouter(prefix="/api/subscriptions", tags=["Subscriptions"])


@router.get("", response_model=List[schemas.SubscriptionOut])
def list_subscriptions(
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return crud.get_subscriptions(db=db, user_id=current_user.id)


@router.post(
    "",
    response_model=schemas.SubscriptionOut,
    status_code=status.HTTP_201_CREATED,
)
def add_subscription(
    payload: schemas.SubscriptionCreate,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return crud.create_subscription(
        db=db, payload=payload, user_id=current_user.id
    )


@router.put("/{sub_id}", response_model=schemas.SubscriptionOut)
def edit_subscription(
    sub_id: str,
    payload: schemas.SubscriptionUpdate,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    updated = crud.update_subscription(
        db=db, sub_id=sub_id, payload=payload, user_id=current_user.id
    )
    if updated is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Subscription not found.",
        )
    return updated


@router.delete("/{sub_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_subscription(
    sub_id: str,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    deleted = crud.delete_subscription(
        db=db, sub_id=sub_id, user_id=current_user.id
    )
    if not deleted:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Subscription not found.",
        )
    return None
