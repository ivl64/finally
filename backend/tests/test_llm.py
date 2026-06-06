"""Tests for the LLM chat flow: mock mode, auto-execution, persistence, prompt."""

import json

import pytest

from app.db import get_connection, reset_initialization
from app.llm import client
from app.llm.prompt import build_messages
from app.llm.schema import ChatResponse
from app.market import PriceCache


@pytest.fixture
def conn(tmp_path, monkeypatch):
    monkeypatch.setenv("DB_PATH", str(tmp_path / "finally.db"))
    reset_initialization()
    c = get_connection()
    yield c
    c.close()
    reset_initialization()


@pytest.fixture
def cache():
    pc = PriceCache()
    pc.update("AAPL", 190.0)
    pc.update("TSLA", 200.0)
    return pc


def _stub_llm(monkeypatch, response: ChatResponse):
    """Force handle_chat to use a fixed LLM response instead of a real call."""
    monkeypatch.setattr("app.llm.service.call_llm", lambda messages: response)


async def test_mock_mode_executes_trade(conn, cache, monkeypatch):
    monkeypatch.setenv("LLM_MOCK", "true")
    from app.llm.service import handle_chat

    result = await handle_chat(conn, cache, "How is my portfolio?")
    assert "Mock response" in result["message"]
    assert len(result["trades_executed"]) == 1
    assert result["trades_executed"][0]["ticker"] == "AAPL"
    assert result["errors"] == []

    portfolio = conn.execute("SELECT ticker, quantity FROM positions").fetchall()
    assert portfolio[0]["ticker"] == "AAPL"
    assert portfolio[0]["quantity"] == 1


async def test_persists_user_and_assistant_messages(conn, cache, monkeypatch):
    monkeypatch.setenv("LLM_MOCK", "true")
    from app.llm.service import handle_chat

    await handle_chat(conn, cache, "hello")
    rows = conn.execute(
        "SELECT role, content, actions FROM chat_messages ORDER BY created_at"
    ).fetchall()
    assert [r["role"] for r in rows] == ["user", "assistant"]
    assert rows[0]["actions"] is None
    actions = json.loads(rows[1]["actions"])
    assert "trades_executed" in actions


async def test_explicit_trade_auto_executed(conn, cache, monkeypatch):
    from app.llm.service import handle_chat

    _stub_llm(
        monkeypatch,
        ChatResponse(
            message="Buying TSLA.",
            trades=[{"ticker": "TSLA", "side": "buy", "quantity": 2}],
        ),
    )
    result = await handle_chat(conn, cache, "buy 2 tsla")
    assert result["trades_executed"][0]["ticker"] == "TSLA"
    assert result["trades_executed"][0]["quantity"] == 2
    assert result["errors"] == []


async def test_insufficient_cash_captured_as_error(conn, cache, monkeypatch):
    from app.llm.service import handle_chat

    _stub_llm(
        monkeypatch,
        ChatResponse(
            message="Buying a lot.",
            trades=[{"ticker": "AAPL", "side": "buy", "quantity": 100000}],
        ),
    )
    result = await handle_chat(conn, cache, "buy everything")
    assert result["trades_executed"] == []
    assert len(result["errors"]) == 1
    assert "Insufficient cash" in result["errors"][0]


async def test_watchlist_add_auto_executed(conn, cache, monkeypatch):
    from app import market_runtime
    from app.llm.service import handle_chat

    started = []
    monkeypatch.setattr(market_runtime, "add_ticker", lambda t: _noop(started, t))
    _stub_llm(
        monkeypatch,
        ChatResponse(
            message="Adding PYPL.",
            watchlist_changes=[{"ticker": "PYPL", "action": "add"}],
        ),
    )
    result = await handle_chat(conn, cache, "watch pypl")
    assert result["watchlist_changes"][0] == {"ticker": "PYPL", "action": "add"}
    assert "PYPL" in started
    row = conn.execute(
        "SELECT ticker FROM watchlist WHERE ticker = 'PYPL'"
    ).fetchone()
    assert row is not None


async def _noop(collector, ticker):
    collector.append(ticker)


def test_mock_response_shape():
    resp = client._mock_response()
    assert isinstance(resp, ChatResponse)
    assert resp.trades[0].ticker == "AAPL"


def test_build_messages_includes_context_and_history():
    portfolio = {"cash_balance": 9000.0, "total_value": 9500.0, "positions": []}
    watchlist = [{"ticker": "AAPL", "price": 190.0}]
    history = [{"role": "user", "content": "hi"}, {"role": "assistant", "content": "hello"}]
    messages = build_messages(portfolio, watchlist, history, "buy aapl")

    assert messages[0]["role"] == "system"
    assert "FinAlly" in messages[0]["content"]
    assert "Cash: $9000.00" in messages[1]["content"]
    assert messages[-1] == {"role": "user", "content": "buy aapl"}
    assert {"role": "assistant", "content": "hello"} in messages
