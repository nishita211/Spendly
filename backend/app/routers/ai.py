from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from .. import models, schemas
from ..database import get_db
from ..services.ai_assistant import generate_ai_chat_response
from ..services.auth import get_current_user

router = APIRouter(prefix="/api/ai", tags=["AI Assistant"])


@router.post("/chat", response_model=schemas.AiChatResponse)
def chat_with_assistant(
    payload: schemas.AiChatRequest,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    history_dicts = [
        {"role": item.role, "content": item.content}
        for item in payload.history
    ]
    return generate_ai_chat_response(
        db=db,
        user_id=current_user.id,
        question=payload.message,
        selected_month=payload.month,
        history=history_dicts,
    )
