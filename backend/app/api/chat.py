"""Chat endpoint: send a message, receive LLM response with executed actions."""

from __future__ import annotations

from fastapi import APIRouter
from pydantic import BaseModel, Field

from app.db import get_connection
from app.llm.service import handle_chat
from app.market_runtime import price_cache

router = APIRouter(prefix="/api/chat", tags=["chat"])


class ChatRequest(BaseModel):
    message: str = Field(..., min_length=1)


@router.post("")
async def chat(req: ChatRequest) -> dict:
    conn = get_connection()
    try:
        return await handle_chat(conn, price_cache, req.message)
    finally:
        conn.close()
