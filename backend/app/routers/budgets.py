from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from .. import crud, models, schemas
from ..database import get_db
from ..services.auth import get_current_user

router = APIRouter(prefix="/api/budgets", tags=["Budgets"])


@router.get("", response_model=List[schemas.BudgetOut])
def list_budgets(
    month: Optional[int] = Query(default=None, ge=1, le=12),
    year: Optional[int] = Query(default=None, ge=2000, le=2100),
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return crud.get_budgets(
        db=db, user_id=current_user.id, month=month, year=year
    )


@router.post(
    "",
    response_model=schemas.BudgetOut,
    status_code=status.HTTP_201_CREATED,
)
def add_budget(
    payload: schemas.BudgetCreate,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    existing = crud.get_budget_by_scope(
        db=db,
        category=payload.category,
        month=payload.month,
        year=payload.year,
        user_id=current_user.id,
    )
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"A budget for {payload.category} ({payload.month:02d}/{payload.year}) already exists.",
        )
    return crud.create_budget(db=db, payload=payload, user_id=current_user.id)


@router.put("/{budget_id}", response_model=schemas.BudgetOut)
def edit_budget(
    budget_id: str,
    payload: schemas.BudgetUpdate,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    existing = crud.get_budget_by_scope(
        db=db,
        category=payload.category,
        month=payload.month,
        year=payload.year,
        user_id=current_user.id,
    )
    if existing is not None and existing.id != budget_id:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Another budget for {payload.category} ({payload.month:02d}/{payload.year}) already exists.",
        )

    updated = crud.update_budget(
        db=db, budget_id=budget_id, payload=payload, user_id=current_user.id
    )
    if updated is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Budget not found.",
        )
    return updated


@router.delete("/{budget_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_budget(
    budget_id: str,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    deleted = crud.delete_budget(
        db=db, budget_id=budget_id, user_id=current_user.id
    )
    if not deleted:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Budget not found.",
        )
    return None
