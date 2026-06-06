"""Core portfolio logic: trade execution, valuation, watchlist, snapshots.

These are standalone callables (conn-first) so route handlers and the LLM
chat flow can both invoke them. They never open their own connection — the
caller owns the connection lifecycle and commits.
"""

from __future__ import annotations

import sqlite3
import uuid
from datetime import datetime, timezone

from app.db import DEFAULT_USER_ID
from app.market import PriceCache


class TradeError(Exception):
    """Raised when a trade fails validation (bad input, insufficient funds/shares)."""


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _get_cash(conn: sqlite3.Connection, user_id: str) -> float:
    row = conn.execute(
        "SELECT cash_balance FROM users_profile WHERE id = ?", (user_id,)
    ).fetchone()
    if row is None:
        raise TradeError(f"No profile for user {user_id!r}")
    return row["cash_balance"]


def _get_position(conn: sqlite3.Connection, user_id: str, ticker: str) -> sqlite3.Row | None:
    return conn.execute(
        "SELECT id, quantity, avg_cost FROM positions WHERE user_id = ? AND ticker = ?",
        (user_id, ticker),
    ).fetchone()


def execute_trade(
    conn: sqlite3.Connection,
    price_cache: PriceCache,
    ticker: str,
    side: str,
    quantity: float,
    user_id: str = DEFAULT_USER_ID,
) -> dict:
    """Execute a market order at the current cached price. Commits on success.

    Validates inputs, sufficient cash (buy) or shares (sell), fills instantly,
    updates positions + cash, logs the trade, and records a value snapshot.
    Raises TradeError on any validation failure.
    """
    ticker = ticker.strip().upper()
    side = side.strip().lower()
    if side not in ("buy", "sell"):
        raise TradeError(f"Invalid side {side!r}; must be 'buy' or 'sell'")
    if quantity <= 0:
        raise TradeError("Quantity must be positive")

    price = price_cache.get_price(ticker)
    if price is None:
        raise TradeError(f"No live price for {ticker}")

    cost = round(price * quantity, 2)
    cash = _get_cash(conn, user_id)
    position = _get_position(conn, user_id, ticker)

    if side == "buy":
        if cost > cash:
            raise TradeError(
                f"Insufficient cash: need ${cost:.2f}, have ${cash:.2f}"
            )
        _apply_buy(conn, user_id, ticker, quantity, price, position)
        new_cash = round(cash - cost, 2)
    else:
        owned = position["quantity"] if position else 0.0
        if quantity > owned:
            raise TradeError(
                f"Insufficient shares: trying to sell {quantity}, own {owned}"
            )
        _apply_sell(conn, user_id, ticker, quantity, position)
        new_cash = round(cash + cost, 2)

    conn.execute(
        "UPDATE users_profile SET cash_balance = ? WHERE id = ?", (new_cash, user_id)
    )

    trade_id = str(uuid.uuid4())
    executed_at = _now()
    conn.execute(
        "INSERT INTO trades (id, user_id, ticker, side, quantity, price, executed_at) "
        "VALUES (?, ?, ?, ?, ?, ?, ?)",
        (trade_id, user_id, ticker, side, quantity, price, executed_at),
    )
    record_snapshot(conn, price_cache, user_id)
    conn.commit()

    return {
        "id": trade_id,
        "ticker": ticker,
        "side": side,
        "quantity": quantity,
        "price": price,
        "cost": cost,
        "cash_balance": new_cash,
        "executed_at": executed_at,
    }


def _apply_buy(
    conn: sqlite3.Connection,
    user_id: str,
    ticker: str,
    quantity: float,
    price: float,
    position: sqlite3.Row | None,
) -> None:
    """Add shares, updating the weighted-average cost basis."""
    if position is None:
        conn.execute(
            "INSERT INTO positions (id, user_id, ticker, quantity, avg_cost, updated_at) "
            "VALUES (?, ?, ?, ?, ?, ?)",
            (str(uuid.uuid4()), user_id, ticker, quantity, price, _now()),
        )
        return
    old_qty = position["quantity"]
    new_qty = old_qty + quantity
    new_avg = round((old_qty * position["avg_cost"] + quantity * price) / new_qty, 4)
    conn.execute(
        "UPDATE positions SET quantity = ?, avg_cost = ?, updated_at = ? WHERE id = ?",
        (new_qty, new_avg, _now(), position["id"]),
    )


def _apply_sell(
    conn: sqlite3.Connection,
    user_id: str,
    ticker: str,
    quantity: float,
    position: sqlite3.Row,
) -> None:
    """Reduce shares; delete the position if fully closed. avg_cost unchanged."""
    new_qty = round(position["quantity"] - quantity, 8)
    if new_qty <= 0:
        conn.execute("DELETE FROM positions WHERE id = ?", (position["id"],))
    else:
        conn.execute(
            "UPDATE positions SET quantity = ?, updated_at = ? WHERE id = ?",
            (new_qty, _now(), position["id"]),
        )


def get_portfolio(
    conn: sqlite3.Connection,
    price_cache: PriceCache,
    user_id: str = DEFAULT_USER_ID,
) -> dict:
    """Return cash, positions with live prices + unrealized P&L, and total value."""
    cash = _get_cash(conn, user_id)
    rows = conn.execute(
        "SELECT ticker, quantity, avg_cost FROM positions WHERE user_id = ? ORDER BY ticker",
        (user_id,),
    ).fetchall()

    positions = []
    positions_value = 0.0
    for row in rows:
        ticker = row["ticker"]
        quantity = row["quantity"]
        avg_cost = row["avg_cost"]
        current_price = price_cache.get_price(ticker)
        market_value = round(current_price * quantity, 2) if current_price is not None else None
        cost_basis = avg_cost * quantity
        unrealized_pnl = round(market_value - cost_basis, 2) if market_value is not None else None
        pnl_percent = (
            round((current_price - avg_cost) / avg_cost * 100, 2)
            if current_price is not None and avg_cost
            else None
        )
        if market_value is not None:
            positions_value += market_value
        positions.append(
            {
                "ticker": ticker,
                "quantity": quantity,
                "avg_cost": round(avg_cost, 4),
                "current_price": current_price,
                "market_value": market_value,
                "unrealized_pnl": unrealized_pnl,
                "pnl_percent": pnl_percent,
            }
        )

    total_value = round(cash + positions_value, 2)
    return {
        "cash_balance": round(cash, 2),
        "positions": positions,
        "positions_value": round(positions_value, 2),
        "total_value": total_value,
    }


def record_snapshot(
    conn: sqlite3.Connection,
    price_cache: PriceCache,
    user_id: str = DEFAULT_USER_ID,
) -> None:
    """Insert a portfolio_snapshots row with the current total value. No commit."""
    portfolio = get_portfolio(conn, price_cache, user_id)
    conn.execute(
        "INSERT INTO portfolio_snapshots (id, user_id, total_value, recorded_at) "
        "VALUES (?, ?, ?, ?)",
        (str(uuid.uuid4()), user_id, portfolio["total_value"], _now()),
    )


def get_history(conn: sqlite3.Connection, user_id: str = DEFAULT_USER_ID) -> list[dict]:
    """Return portfolio value snapshots ordered oldest-first (for the P&L chart)."""
    rows = conn.execute(
        "SELECT total_value, recorded_at FROM portfolio_snapshots "
        "WHERE user_id = ? ORDER BY recorded_at ASC",
        (user_id,),
    ).fetchall()
    return [{"total_value": r["total_value"], "recorded_at": r["recorded_at"]} for r in rows]


def get_watchlist(
    conn: sqlite3.Connection,
    price_cache: PriceCache,
    user_id: str = DEFAULT_USER_ID,
) -> list[dict]:
    """Return watchlist tickers with their latest cached price snapshot."""
    rows = conn.execute(
        "SELECT ticker FROM watchlist WHERE user_id = ? ORDER BY added_at",
        (user_id,),
    ).fetchall()
    result = []
    for row in rows:
        ticker = row["ticker"]
        update = price_cache.get(ticker)
        result.append(
            {
                "ticker": ticker,
                **(
                    update.to_dict()
                    if update is not None
                    else {"price": None, "change": None, "change_percent": None, "direction": "flat"}
                ),
            }
        )
    return result


def add_to_watchlist(
    conn: sqlite3.Connection,
    ticker: str,
    user_id: str = DEFAULT_USER_ID,
) -> dict:
    """Add a ticker to the watchlist. Idempotent. Returns the added/existing ticker.

    Does NOT start the market data stream — the caller wires that (it's async).
    """
    ticker = ticker.strip().upper()
    if not ticker:
        raise TradeError("Ticker must not be empty")
    conn.execute(
        "INSERT OR IGNORE INTO watchlist (id, user_id, ticker, added_at) VALUES (?, ?, ?, ?)",
        (str(uuid.uuid4()), user_id, ticker, _now()),
    )
    conn.commit()
    return {"ticker": ticker}


def remove_from_watchlist(
    conn: sqlite3.Connection,
    ticker: str,
    user_id: str = DEFAULT_USER_ID,
) -> dict:
    """Remove a ticker from the watchlist. Idempotent.

    Does NOT stop the market data stream — the caller wires that (it's async).
    """
    ticker = ticker.strip().upper()
    conn.execute(
        "DELETE FROM watchlist WHERE user_id = ? AND ticker = ?", (user_id, ticker)
    )
    conn.commit()
    return {"ticker": ticker}
