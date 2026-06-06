"""Watchlist endpoints: list, add, remove tickers."""

from __future__ import annotations

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from app.db import get_connection
from app.market_runtime import add_ticker as start_stream
from app.market_runtime import price_cache
from app.market_runtime import remove_ticker as stop_stream
from app.portfolio import service

router = APIRouter(prefix="/api/watchlist", tags=["watchlist"])


class WatchlistRequest(BaseModel):
    ticker: str = Field(..., min_length=1)


@router.get("")
async def get_watchlist() -> list[dict]:
    conn = get_connection()
    try:
        return service.get_watchlist(conn, price_cache)
    finally:
        conn.close()


@router.post("")
async def add_ticker(req: WatchlistRequest) -> dict:
    conn = get_connection()
    try:
        result = service.add_to_watchlist(conn, req.ticker)
    except service.TradeError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    finally:
        conn.close()
    await start_stream(result["ticker"])
    return result


@router.delete("/{ticker}")
async def remove_ticker(ticker: str) -> dict:
    conn = get_connection()
    try:
        result = service.remove_from_watchlist(conn, ticker)
    finally:
        conn.close()
    await stop_stream(result["ticker"])
    return result
