"""Tests for SQLite schema init and seeding."""

import sqlite3

import pytest

from app.db import database
from app.db.database import (
    DEFAULT_CASH_BALANCE,
    DEFAULT_TICKERS,
    DEFAULT_USER_ID,
    get_connection,
    reset_initialization,
)

EXPECTED_TABLES = {
    "users_profile",
    "watchlist",
    "positions",
    "trades",
    "portfolio_snapshots",
    "chat_messages",
}


@pytest.fixture
def db_path(tmp_path, monkeypatch):
    """Point DB_PATH at a fresh temp file and reset the init flag."""
    path = tmp_path / "finally.db"
    monkeypatch.setenv("DB_PATH", str(path))
    reset_initialization()
    yield path
    reset_initialization()


def _table_names(conn: sqlite3.Connection) -> set[str]:
    rows = conn.execute("SELECT name FROM sqlite_master WHERE type='table'").fetchall()
    return {r["name"] for r in rows}


def test_creates_all_tables(db_path):
    conn = get_connection()
    assert EXPECTED_TABLES <= _table_names(conn)


def test_seeds_default_user(db_path):
    conn = get_connection()
    row = conn.execute("SELECT id, cash_balance FROM users_profile").fetchone()
    assert row["id"] == DEFAULT_USER_ID
    assert row["cash_balance"] == DEFAULT_CASH_BALANCE


def test_seeds_default_watchlist(db_path):
    conn = get_connection()
    tickers = {r["ticker"] for r in conn.execute("SELECT ticker FROM watchlist").fetchall()}
    assert tickers == set(DEFAULT_TICKERS)


def test_init_is_idempotent(db_path):
    get_connection()
    reset_initialization()  # force re-run of _ensure_initialized on a populated db
    conn = get_connection()
    count = conn.execute("SELECT COUNT(*) AS c FROM watchlist").fetchone()["c"]
    assert count == len(DEFAULT_TICKERS)


def test_watchlist_ticker_unique_per_user(db_path):
    conn = get_connection()
    with pytest.raises(sqlite3.IntegrityError):
        conn.execute(
            "INSERT INTO watchlist (id, user_id, ticker, added_at) VALUES (?, ?, ?, ?)",
            ("dup", DEFAULT_USER_ID, "AAPL", "2026-01-01T00:00:00+00:00"),
        )


def test_trade_side_check_constraint(db_path):
    conn = get_connection()
    with pytest.raises(sqlite3.IntegrityError):
        conn.execute(
            "INSERT INTO trades (id, user_id, ticker, side, quantity, price, executed_at) "
            "VALUES (?, ?, ?, ?, ?, ?, ?)",
            ("t1", DEFAULT_USER_ID, "AAPL", "hold", 1, 100.0, "2026-01-01T00:00:00+00:00"),
        )


def test_get_db_path_uses_env(monkeypatch):
    monkeypatch.setenv("DB_PATH", "/tmp/custom.db")
    assert database.get_db_path() == "/tmp/custom.db"
