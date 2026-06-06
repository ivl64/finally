"""Portfolio endpoints: positions, trade execution, value history."""

from __future__ import annotations

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from app.db import get_connection
from app.market_runtime import price_cache
from app.portfolio import service

router = APIRouter(prefix="/api/portfolio", tags=["portfolio"])


class TradeRequest(BaseModel):
    ticker: str = Field(..., min_length=1)
    quantity: float = Field(..., gt=0)
    side: str = Field(..., pattern="^(buy|sell)$")


@router.get("")
async def get_portfolio() -> dict:
    conn = get_connection()
    try:
        return service.get_portfolio(conn, price_cache)
    finally:
        conn.close()


@router.post("/trade")
async def execute_trade(req: TradeRequest) -> dict:
    conn = get_connection()
    try:
        return service.execute_trade(conn, price_cache, req.ticker, req.side, req.quantity)
    except service.TradeError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    finally:
        conn.close()


@router.get("/history")
async def get_history() -> list[dict]:
    conn = get_connection()
    try:
        return service.get_history(conn)
    finally:
        conn.close()
