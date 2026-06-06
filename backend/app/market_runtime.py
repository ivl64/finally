"""Shared market data runtime: the process-wide price cache and data source.

The PriceCache and MarketDataSource are singletons for the single-user app.
The SSE stream router reads the cache; watchlist endpoints mutate the source's
tracked ticker set so prices start/stop flowing as tickers are added/removed.
"""

from __future__ import annotations

from app.market import MarketDataSource, PriceCache, create_market_data_source

price_cache = PriceCache()
market_source: MarketDataSource = create_market_data_source(price_cache)


async def add_ticker(ticker: str) -> None:
    """Begin streaming prices for a ticker."""
    await market_source.add_ticker(ticker)


async def remove_ticker(ticker: str) -> None:
    """Stop streaming prices for a ticker and drop it from the cache."""
    await market_source.remove_ticker(ticker)
