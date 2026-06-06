"""API route-level tests: status codes and response shapes for all endpoints.

Drives the real FastAPI app through TestClient. The DB is redirected to a temp
file and the shared price_cache singleton is seeded directly. The TestClient is
used without its context manager so the lifespan (real market loop) never starts.
"""

import pytest
from fastapi.testclient import TestClient


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setenv("DB_PATH", str(tmp_path / "finally.db"))
    monkeypatch.setenv("LLM_MOCK", "true")

    from app.db import reset_initialization

    reset_initialization()

    import app.main as main_module
    from app.market_runtime import price_cache

    # Seed prices for the default watchlist so trades/valuation have data.
    for ticker, price in {"AAPL": 190.0, "GOOGL": 175.0, "TSLA": 250.0}.items():
        price_cache.update(ticker, price)

    yield TestClient(main_module.app)

    reset_initialization()


def test_health_ok(client):
    resp = client.get("/api/health")
    assert resp.status_code == 200
    assert resp.json() == {"status": "ok"}


def test_get_portfolio_shape(client):
    resp = client.get("/api/portfolio")
    assert resp.status_code == 200
    body = resp.json()
    assert set(body) >= {"cash_balance", "positions", "positions_value", "total_value"}
    assert body["cash_balance"] == 10000.0
    assert body["positions"] == []


def test_get_watchlist_shape(client):
    resp = client.get("/api/watchlist")
    assert resp.status_code == 200
    body = resp.json()
    assert isinstance(body, list)
    assert len(body) == 10  # default seed
    aapl = next(w for w in body if w["ticker"] == "AAPL")
    assert aapl["price"] == 190.0


def test_trade_buy_success(client):
    resp = client.post(
        "/api/portfolio/trade", json={"ticker": "AAPL", "side": "buy", "quantity": 5}
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["ticker"] == "AAPL"
    assert body["price"] == 190.0
    assert body["cash_balance"] == 10000.0 - 5 * 190.0

    portfolio = client.get("/api/portfolio").json()
    assert portfolio["positions"][0]["ticker"] == "AAPL"
    assert portfolio["positions"][0]["quantity"] == 5


def test_trade_insufficient_cash_returns_400(client):
    resp = client.post(
        "/api/portfolio/trade", json={"ticker": "AAPL", "side": "buy", "quantity": 100000}
    )
    assert resp.status_code == 400
    assert "Insufficient cash" in resp.json()["detail"]


def test_trade_invalid_side_returns_422(client):
    resp = client.post(
        "/api/portfolio/trade", json={"ticker": "AAPL", "side": "hold", "quantity": 1}
    )
    assert resp.status_code == 422  # pydantic pattern rejection


def test_trade_nonpositive_quantity_returns_422(client):
    resp = client.post(
        "/api/portfolio/trade", json={"ticker": "AAPL", "side": "buy", "quantity": 0}
    )
    assert resp.status_code == 422


def test_trade_unknown_ticker_returns_400(client):
    resp = client.post(
        "/api/portfolio/trade", json={"ticker": "ZZZZ", "side": "buy", "quantity": 1}
    )
    assert resp.status_code == 400
    assert "No live price" in resp.json()["detail"]


def test_history_records_after_trade(client):
    client.post("/api/portfolio/trade", json={"ticker": "AAPL", "side": "buy", "quantity": 1})
    resp = client.get("/api/portfolio/history")
    assert resp.status_code == 200
    history = resp.json()
    assert len(history) >= 1
    assert set(history[0]) == {"total_value", "recorded_at"}


def test_watchlist_add_returns_ticker(client):
    resp = client.post("/api/watchlist", json={"ticker": "pypl"})
    assert resp.status_code == 200
    assert resp.json() == {"ticker": "PYPL"}
    tickers = [w["ticker"] for w in client.get("/api/watchlist").json()]
    assert "PYPL" in tickers


def test_watchlist_remove(client):
    resp = client.delete("/api/watchlist/AAPL")
    assert resp.status_code == 200
    assert resp.json() == {"ticker": "AAPL"}
    tickers = [w["ticker"] for w in client.get("/api/watchlist").json()]
    assert "AAPL" not in tickers


def test_chat_mock_executes_trade(client):
    resp = client.post("/api/chat", json={"message": "how is my portfolio?"})
    assert resp.status_code == 200
    body = resp.json()
    assert "Mock response" in body["message"]
    assert body["trades_executed"][0]["ticker"] == "AAPL"
    assert body["errors"] == []


def test_chat_empty_message_returns_422(client):
    resp = client.post("/api/chat", json={"message": ""})
    assert resp.status_code == 422
