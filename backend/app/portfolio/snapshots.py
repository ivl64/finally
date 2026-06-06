"""Background task that records a portfolio value snapshot every 30 seconds."""

from __future__ import annotations

import asyncio
import logging

from app.db import get_connection
from app.market import PriceCache

from .service import record_snapshot

logger = logging.getLogger(__name__)

SNAPSHOT_INTERVAL_SECONDS = 30


async def snapshot_loop(price_cache: PriceCache) -> None:
    """Record a snapshot on a fixed cadence until cancelled."""
    while True:
        await asyncio.sleep(SNAPSHOT_INTERVAL_SECONDS)
        conn = get_connection()
        try:
            record_snapshot(conn, price_cache)
            conn.commit()
        except Exception:
            logger.exception("Failed to record portfolio snapshot")
        finally:
            conn.close()
