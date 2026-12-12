from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from .. import crud, models, schemas
from ..database import get_db
from ..services.auth import get_current_user

router = APIRouter(prefix="/api/goals", tags=["Savings Goals"])


@router.get("", response_model=List[schemas.SavingsGoalOut])
def list_goals(
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return crud.get_goals(db=db, user_id=current_user.id)


@router.post(
    "",
    response_model=schemas.SavingsGoalOut,
    status_code=status.HTTP_201_CREATED,
)
def add_goal(
    payload: schemas.SavingsGoalCreate,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return crud.create_goal(db=db, payload=payload, user_id=current_user.id)


@router.put("/{goal_id}", response_model=schemas.SavingsGoalOut)
def edit_goal(
    goal_id: str,
    payload: schemas.SavingsGoalUpdate,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    updated = crud.update_goal(
        db=db, goal_id=goal_id, payload=payload, user_id=current_user.id
    )
    if updated is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Savings goal not found.",
        )
    return updated


@router.delete("/{goal_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_goal(
    goal_id: str,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    deleted = crud.delete_goal(
        db=db, goal_id=goal_id, user_id=current_user.id
    )
    if not deleted:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Savings goal not found.",
        )
    return None
