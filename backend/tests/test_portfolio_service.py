"""Tests for portfolio service: trades, valuation, watchlist, snapshots."""

import pytest

from app.db import get_connection, reset_initialization
from app.market import PriceCache
from app.portfolio import service
from app.portfolio.service import TradeError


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
    pc.update("AAPL", 100.0)
    pc.update("TSLA", 200.0)
    return pc


def test_buy_decrements_cash_and_creates_position(conn, cache):
    result = service.execute_trade(conn, cache, "AAPL", "buy", 10)
    assert result["price"] == 100.0
    assert result["cost"] == 1000.0
    assert result["cash_balance"] == 9000.0

    portfolio = service.get_portfolio(conn, cache)
    assert portfolio["cash_balance"] == 9000.0
    pos = portfolio["positions"][0]
    assert pos["ticker"] == "AAPL"
    assert pos["quantity"] == 10
    assert pos["avg_cost"] == 100.0


def test_buy_updates_weighted_avg_cost(conn, cache):
    service.execute_trade(conn, cache, "AAPL", "buy", 10)  # @100
    cache.update("AAPL", 120.0)
    service.execute_trade(conn, cache, "AAPL", "buy", 10)  # @120
    portfolio = service.get_portfolio(conn, cache)
    pos = portfolio["positions"][0]
    assert pos["quantity"] == 20
    assert pos["avg_cost"] == 110.0  # (10*100 + 10*120) / 20


def test_buy_insufficient_cash_raises(conn, cache):
    with pytest.raises(TradeError, match="Insufficient cash"):
        service.execute_trade(conn, cache, "AAPL", "buy", 1000)  # 100k > 10k


def test_sell_increments_cash_and_reduces_position(conn, cache):
    service.execute_trade(conn, cache, "AAPL", "buy", 10)  # cash 9000
    result = service.execute_trade(conn, cache, "AAPL", "sell", 4)  # +400
    assert result["cash_balance"] == 9400.0
    portfolio = service.get_portfolio(conn, cache)
    assert portfolio["positions"][0]["quantity"] == 6


def test_sell_all_closes_position(conn, cache):
    service.execute_trade(conn, cache, "AAPL", "buy", 10)
    service.execute_trade(conn, cache, "AAPL", "sell", 10)
    portfolio = service.get_portfolio(conn, cache)
    assert portfolio["positions"] == []


def test_sell_more_than_owned_raises(conn, cache):
    service.execute_trade(conn, cache, "AAPL", "buy", 5)
    with pytest.raises(TradeError, match="Insufficient shares"):
        service.execute_trade(conn, cache, "AAPL", "sell", 6)


def test_trade_unknown_ticker_raises(conn, cache):
    with pytest.raises(TradeError, match="No live price"):
        service.execute_trade(conn, cache, "ZZZZ", "buy", 1)


def test_invalid_side_raises(conn, cache):
    with pytest.raises(TradeError, match="Invalid side"):
        service.execute_trade(conn, cache, "AAPL", "hold", 1)


def test_nonpositive_quantity_raises(conn, cache):
    with pytest.raises(TradeError, match="positive"):
        service.execute_trade(conn, cache, "AAPL", "buy", 0)


def test_unrealized_pnl_computed(conn, cache):
    service.execute_trade(conn, cache, "AAPL", "buy", 10)  # @100
    cache.update("AAPL", 110.0)  # +10%
    portfolio = service.get_portfolio(conn, cache)
    pos = portfolio["positions"][0]
    assert pos["current_price"] == 110.0
    assert pos["market_value"] == 1100.0
    assert pos["unrealized_pnl"] == 100.0
    assert pos["pnl_percent"] == 10.0


def test_total_value_includes_cash_and_positions(conn, cache):
    service.execute_trade(conn, cache, "AAPL", "buy", 10)  # 1000 in stock, 9000 cash
    portfolio = service.get_portfolio(conn, cache)
    assert portfolio["total_value"] == 10000.0


def test_trade_records_snapshot_and_history(conn, cache):
    service.execute_trade(conn, cache, "AAPL", "buy", 10)
    history = service.get_history(conn)
    assert len(history) == 1
    assert history[0]["total_value"] == 10000.0


def test_fractional_shares(conn, cache):
    result = service.execute_trade(conn, cache, "AAPL", "buy", 2.5)
    assert result["cost"] == 250.0
    portfolio = service.get_portfolio(conn, cache)
    assert portfolio["positions"][0]["quantity"] == 2.5


def test_add_to_watchlist_idempotent(conn, cache):
    service.add_to_watchlist(conn, "PYPL")
    service.add_to_watchlist(conn, "pypl")  # case-normalized dup
    wl = service.get_watchlist(conn, cache)
    tickers = [w["ticker"] for w in wl]
    assert tickers.count("PYPL") == 1


def test_remove_from_watchlist(conn, cache):
    service.remove_from_watchlist(conn, "AAPL")
    wl = service.get_watchlist(conn, cache)
    assert "AAPL" not in [w["ticker"] for w in wl]


def test_watchlist_includes_price(conn, cache):
    wl = service.get_watchlist(conn, cache)
    aapl = next(w for w in wl if w["ticker"] == "AAPL")
    assert aapl["price"] == 100.0


def test_watchlist_unknown_price_is_none(conn, cache):
    service.add_to_watchlist(conn, "PYPL")  # no price in cache
    wl = service.get_watchlist(conn, cache)
    pypl = next(w for w in wl if w["ticker"] == "PYPL")
    assert pypl["price"] is None
