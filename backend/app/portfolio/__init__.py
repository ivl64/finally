"""Portfolio domain: trade execution, valuation, watchlist, and snapshots."""

from .service import (
    add_to_watchlist,
    execute_trade,
    get_history,
    get_portfolio,
    get_watchlist,
    record_snapshot,
    remove_from_watchlist,
)

__all__ = [
    "add_to_watchlist",
    "execute_trade",
    "get_history",
    "get_portfolio",
    "get_watchlist",
    "record_snapshot",
    "remove_from_watchlist",
]
