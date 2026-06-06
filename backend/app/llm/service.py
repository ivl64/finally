"""Chat orchestration: context → LLM → auto-execute trades/watchlist → persist."""

from __future__ import annotations

import json
import sqlite3
import uuid
from datetime import datetime, timezone

from app.db import DEFAULT_USER_ID
from app.market import PriceCache
from app.portfolio import service as portfolio_service

from .client import call_llm
from .prompt import build_messages
from .schema import ChatResponse, TradeAction, WatchlistAction

HISTORY_LIMIT = 20


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _load_history(conn: sqlite3.Connection, user_id: str) -> list[dict]:
    """Last HISTORY_LIMIT messages, oldest-first, for conversation context."""
    rows = conn.execute(
        "SELECT role, content FROM chat_messages WHERE user_id = ? "
        "ORDER BY created_at DESC LIMIT ?",
        (user_id, HISTORY_LIMIT),
    ).fetchall()
    return [{"role": r["role"], "content": r["content"]} for r in reversed(rows)]


def _store_message(
    conn: sqlite3.Connection,
    user_id: str,
    role: str,
    content: str,
    actions: dict | None = None,
) -> None:
    conn.execute(
        "INSERT INTO chat_messages (id, user_id, role, content, actions, created_at) "
        "VALUES (?, ?, ?, ?, ?, ?)",
        (
            str(uuid.uuid4()),
            user_id,
            role,
            content,
            json.dumps(actions) if actions is not None else None,
            _now(),
        ),
    )
    conn.commit()


def _execute_trade(
    conn: sqlite3.Connection,
    price_cache: PriceCache,
    trade: TradeAction,
    user_id: str,
) -> tuple[dict | None, str | None]:
    """Run one trade through the same validation as manual trades."""
    try:
        result = portfolio_service.execute_trade(
            conn, price_cache, trade.ticker, trade.side, trade.quantity, user_id
        )
        return result, None
    except portfolio_service.TradeError as exc:
        return None, f"Trade {trade.side} {trade.quantity} {trade.ticker}: {exc}"


async def _apply_watchlist_change(
    conn: sqlite3.Connection,
    change: WatchlistAction,
    user_id: str,
) -> tuple[dict | None, str | None]:
    """Add/remove a watchlist ticker and start/stop its price stream."""
    from app import market_runtime

    try:
        if change.action == "add":
            result = portfolio_service.add_to_watchlist(conn, change.ticker, user_id)
            await market_runtime.add_ticker(result["ticker"])
        else:
            result = portfolio_service.remove_from_watchlist(conn, change.ticker, user_id)
            await market_runtime.remove_ticker(result["ticker"])
        return {"ticker": result["ticker"], "action": change.action}, None
    except portfolio_service.TradeError as exc:
        return None, f"Watchlist {change.action} {change.ticker}: {exc}"


async def handle_chat(
    conn: sqlite3.Connection,
    price_cache: PriceCache,
    user_message: str,
    user_id: str = DEFAULT_USER_ID,
) -> dict:
    """Full chat flow. Returns {message, trades_executed, watchlist_changes, errors}."""
    portfolio = portfolio_service.get_portfolio(conn, price_cache, user_id)
    watchlist = portfolio_service.get_watchlist(conn, price_cache, user_id)
    history = _load_history(conn, user_id)

    _store_message(conn, user_id, "user", user_message)

    messages = build_messages(portfolio, watchlist, history, user_message)
    llm_response: ChatResponse = call_llm(messages)

    trades_executed: list[dict] = []
    watchlist_changes: list[dict] = []
    errors: list[str] = []

    for trade in llm_response.trades:
        result, error = _execute_trade(conn, price_cache, trade, user_id)
        if result is not None:
            trades_executed.append(result)
        if error is not None:
            errors.append(error)

    for change in llm_response.watchlist_changes:
        result, error = await _apply_watchlist_change(conn, change, user_id)
        if result is not None:
            watchlist_changes.append(result)
        if error is not None:
            errors.append(error)

    actions = {
        "trades_executed": trades_executed,
        "watchlist_changes": watchlist_changes,
        "errors": errors,
    }
    _store_message(conn, user_id, "assistant", llm_response.message, actions)

    return {"message": llm_response.message, **actions}
