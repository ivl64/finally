"""SQLite database: connection factory, lazy schema init, and default seeding."""

from __future__ import annotations

import os
import sqlite3
import uuid
from datetime import datetime, timezone
from pathlib import Path

DEFAULT_USER_ID = "default"
DEFAULT_CASH_BALANCE = 10000.0
DEFAULT_TICKERS = [
    "AAPL", "GOOGL", "MSFT", "AMZN", "TSLA",
    "NVDA", "META", "JPM", "V", "NFLX",
]

_SCHEMA_PATH = Path(__file__).parent / "schema.sql"
_initialized = False


def _now() -> str:
    """Current UTC time as an ISO 8601 string."""
    return datetime.now(timezone.utc).isoformat()


def get_db_path() -> str:
    """Resolve the SQLite file path from DB_PATH, defaulting to project db/finally.db."""
    env_path = os.getenv("DB_PATH")
    if env_path:
        return env_path
    # backend/app/db/database.py -> project root is three parents up from app/db
    project_root = Path(__file__).resolve().parents[3]
    return str(project_root / "db" / "finally.db")


def get_connection() -> sqlite3.Connection:
    """Open a SQLite connection with row access by column name and FKs enabled.

    Lazily initializes the schema and seed data on first use.
    """
    path = get_db_path()
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(path)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    _ensure_initialized(conn)
    return conn


def _ensure_initialized(conn: sqlite3.Connection) -> None:
    """Create tables if missing and seed defaults if the user profile is empty."""
    global _initialized
    if _initialized:
        return
    conn.executescript(_SCHEMA_PATH.read_text())
    _seed(conn)
    conn.commit()
    _initialized = True


def _seed(conn: sqlite3.Connection) -> None:
    """Insert the default user profile and watchlist if they don't exist yet."""
    has_user = conn.execute("SELECT 1 FROM users_profile LIMIT 1").fetchone()
    if has_user:
        return

    conn.execute(
        "INSERT INTO users_profile (id, cash_balance, created_at) VALUES (?, ?, ?)",
        (DEFAULT_USER_ID, DEFAULT_CASH_BALANCE, _now()),
    )
    conn.executemany(
        "INSERT INTO watchlist (id, user_id, ticker, added_at) VALUES (?, ?, ?, ?)",
        [(str(uuid.uuid4()), DEFAULT_USER_ID, ticker, _now()) for ticker in DEFAULT_TICKERS],
    )


def reset_initialization() -> None:
    """Reset the cached init flag. For tests that swap DB_PATH between runs."""
    global _initialized
    _initialized = False
