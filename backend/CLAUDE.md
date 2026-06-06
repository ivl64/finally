# Backend — Developer Guide

## Project Setup

```bash
cd backend
uv sync --extra dev   # Install all dependencies including test/lint tools
```

## Market Data API

The market data subsystem lives in `app/market/`. Use these imports:

```python
from app.market import PriceCache, PriceUpdate, MarketDataSource, create_market_data_source
```

### Core Types

- **`PriceUpdate`** — Immutable dataclass: `ticker`, `price`, `previous_price`, `timestamp`, plus properties `change`, `change_percent`, `direction` ("up"/"down"/"flat"), and `to_dict()` for JSON serialization.

- **`PriceCache`** — Thread-safe in-memory store. Key methods:
  - `update(ticker, price, timestamp=None) -> PriceUpdate`
  - `get(ticker) -> PriceUpdate | None`
  - `get_price(ticker) -> float | None`
  - `get_all() -> dict[str, PriceUpdate]`
  - `remove(ticker)`
  - `version` property — monotonic counter, increments on every update (for SSE change detection)

- **`MarketDataSource`** — Abstract interface implemented by `SimulatorDataSource` and `MassiveDataSource`. Lifecycle: `start(tickers)` -> `add_ticker()` / `remove_ticker()` -> `stop()`.

- **`create_market_data_source(cache)`** — Factory. Returns `MassiveDataSource` if `MASSIVE_API_KEY` is set, otherwise `SimulatorDataSource`.

### SSE Streaming

```python
from app.market import create_stream_router

router = create_stream_router(price_cache)  # Returns FastAPI APIRouter
# Endpoint: GET /api/stream/prices (text/event-stream)
```

### Seed Data

Default tickers: AAPL, GOOGL, MSFT, AMZN, TSLA, NVDA, META, JPM, V, NFLX. Seed prices and per-ticker volatility/drift params are in `app/market/seed_prices.py`.

## Portfolio API

Domain logic lives in `app/portfolio/service.py` as standalone callables (conn-first).
Import these directly (e.g. from the chat flow) — they validate and commit themselves:

```python
from app.portfolio import service
from app.db import get_connection
from app.market_runtime import price_cache

conn = get_connection()
service.execute_trade(conn, price_cache, "AAPL", "buy", 10)   # raises service.TradeError on bad input/funds
service.add_to_watchlist(conn, "PYPL")                          # idempotent; does NOT start the stream
service.remove_from_watchlist(conn, "AAPL")                     # idempotent; does NOT stop the stream
```

- `execute_trade(conn, price_cache, ticker, side, quantity, user_id="default")` — fills at the live cached price, updates position (weighted avg cost on buy) + cash, logs the trade, records a snapshot, commits. Raises `service.TradeError` (HTTP 400 in routes) on invalid side, non-positive qty, unknown ticker, insufficient cash/shares.
- `get_portfolio(conn, price_cache, user_id)` — cash, positions with current price + unrealized P&L, total value.
- `get_history(conn, user_id)` — snapshot list (oldest first) for the P&L chart.
- Watchlist helpers normalize+uppercase the ticker. The HTTP routes additionally call `market_runtime.add_ticker`/`remove_ticker` to start/stop the price stream — call those yourself if mutating the watchlist outside the routes and you want live prices to follow.

A background task records a portfolio snapshot every 30s (`app/portfolio/snapshots.py`, started in the lifespan).

## Chat API (LLM)

`POST /api/chat` — body `{"message": string}`. Returns:

```json
{
  "message": "assistant text shown to the user",
  "trades_executed": [{"ticker": "AAPL", "side": "buy", "quantity": 5, "price": 190.0, ...}],
  "watchlist_changes": [{"ticker": "NVDA", "action": "add"}],
  "errors": ["Trade buy 100000 AAPL: Insufficient cash: ..."]
}
```

Flow (`app/llm/`): load portfolio + watchlist + last 20 chat_messages → build prompt → call
OpenRouter/Cerebras (`openrouter/openai/gpt-oss-120b`, structured output via the `ChatResponse`
Pydantic model) → auto-execute trades and watchlist changes through `app.portfolio.service`
(same validation as manual ops; failures land in `errors`, never raise) → store user + assistant
messages in `chat_messages` (assistant row's `actions` column holds the executed-actions JSON).

- `LLM_MOCK=true` skips the API call and returns a deterministic response (buys 1 AAPL). Used by E2E.
- Watchlist adds/removes from chat also start/stop the live price stream via `market_runtime`.

## Running Tests

```bash
uv run --extra dev pytest -v              # All tests
uv run --extra dev pytest --cov=app       # With coverage
uv run --extra dev ruff check app/ tests/ # Lint
```

## Demo

```bash
uv run market_data_demo.py   # Live terminal dashboard with simulated prices
```
