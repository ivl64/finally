"""FinAlly FastAPI application: API routes, SSE streaming, static frontend."""

from __future__ import annotations

import asyncio
import logging
from contextlib import asynccontextmanager
from pathlib import Path

from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles

# Load .env from the project root before anything reads environment variables.
_PROJECT_ROOT = Path(__file__).resolve().parents[2]
load_dotenv(_PROJECT_ROOT / ".env")

from app.api import chat, portfolio, watchlist  # noqa: E402
from app.db import get_connection  # noqa: E402
from app.market import create_stream_router  # noqa: E402
from app.market_runtime import market_source, price_cache  # noqa: E402
from app.portfolio.snapshots import snapshot_loop  # noqa: E402

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

_STATIC_DIR = Path(__file__).resolve().parent.parent / "static"


def _load_watchlist_tickers() -> list[str]:
    """Read the current watchlist tickers from the DB (lazily initializes/seeds)."""
    conn = get_connection()
    try:
        rows = conn.execute("SELECT ticker FROM watchlist").fetchall()
        return [row["ticker"] for row in rows]
    finally:
        conn.close()


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Start the market data source and snapshot task on boot; stop them on shutdown."""
    logger.info("FinAlly backend starting up")
    tickers = _load_watchlist_tickers()
    await market_source.start(tickers)
    logger.info("Market data source started with %d tickers", len(tickers))
    snapshot_task = asyncio.create_task(snapshot_loop(price_cache))
    try:
        yield
    finally:
        snapshot_task.cancel()
        await market_source.stop()
        logger.info("FinAlly backend shutting down")


app = FastAPI(title="FinAlly", version="0.1.0", lifespan=lifespan)

app.include_router(portfolio.router)
app.include_router(watchlist.router)
app.include_router(chat.router)
app.include_router(create_stream_router(price_cache))


@app.get("/api/health", tags=["system"])
async def health() -> dict:
    """Health check for Docker/deployment."""
    return {"status": "ok"}


def _mount_static() -> None:
    """Serve the Next.js static export at the root, if it has been built.

    Guarded so the app still boots for backend-only test runs where static/
    does not exist. In the Docker image the export is copied here.
    """
    if _STATIC_DIR.is_dir():
        app.mount("/", StaticFiles(directory=_STATIC_DIR, html=True), name="static")
        logger.info("Serving static frontend from %s", _STATIC_DIR)
    else:
        logger.warning("Static dir %s not found; frontend not served", _STATIC_DIR)


_mount_static()
