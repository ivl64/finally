# FinAlly — AI Trading Workstation

A visually rich, AI-powered trading workstation that streams live market data, simulates portfolio trading, and integrates an LLM chat assistant that can analyze positions and execute trades via natural language. It looks and feels like a modern Bloomberg terminal with an AI copilot.

Built entirely by coding agents as the capstone project for an agentic AI coding course. Agents collaborate through shared documents in [`planning/`](planning/).

---

## Project Status

FinAlly is under active development. The market data backend is complete; the rest of the platform is being built out.

| Component | Status |
|---|---|
| Market data subsystem (simulator + Massive API, price cache, SSE factory) | ✅ Complete, 73 tests passing |
| Database (SQLite schema, lazy init, seed data) | 📋 Planned |
| Portfolio engine (trades, P&L, snapshots) | 📋 Planned |
| LLM chat assistant (LiteLLM → OpenRouter/Cerebras) | 📋 Planned |
| REST + SSE API routes | 📋 Planned |
| Frontend (Next.js terminal UI) | 📋 Planned |
| Docker packaging & start/stop scripts | 📋 Planned |

See [`planning/MARKET_DATA_SUMMARY.md`](planning/MARKET_DATA_SUMMARY.md) for details on what's built, and [`planning/PLAN.md`](planning/PLAN.md) for the full specification.

---

## Vision

When complete, a user runs a single Docker command, a browser opens to `http://localhost:8000`, and — with no login or signup — they immediately get:

- A watchlist of 10 default tickers with live-updating prices
- $10,000 in virtual cash
- A dark, data-dense trading terminal
- An AI chat panel ready to assist

### What the user can do

- **Watch prices stream** — prices flash green (uptick) or red (downtick) with fading CSS animations
- **View sparkline mini-charts** — accumulated on the frontend from the SSE stream since page load
- **Click a ticker** for a larger detailed chart
- **Buy and sell shares** — market orders only, instant fill, no fees, no confirmation
- **Monitor the portfolio** — a P&L heatmap (treemap), a portfolio-value chart, and a positions table
- **Chat with the AI assistant** — ask about holdings, get analysis, and have the AI execute trades and manage the watchlist via natural language

---

## Architecture

A single Docker container serves everything on port 8000:

```
┌─────────────────────────────────────────────┐
│  Docker Container (port 8000)               │
│                                             │
│  FastAPI (Python / uv)                      │
│  ├── /api/*          REST endpoints         │
│  ├── /api/stream/*   SSE streaming          │
│  └── /*              Static Next.js export  │
│                                             │
│  SQLite database (volume-mounted)           │
│  Background task: market data poll/sim      │
└─────────────────────────────────────────────┘
```

| Layer | Choice | Why |
|---|---|---|
| Frontend | Next.js (static export), TypeScript, Tailwind | Single origin, no CORS, one port |
| Backend | FastAPI (Python, `uv`) | Fast, modern, reproducible lockfile |
| Real-time | Server-Sent Events | One-way push is all we need; universal support |
| Database | SQLite (single file) | No auth = no multi-user = no DB server |
| AI | LiteLLM → OpenRouter (Cerebras) with structured outputs | Fast inference, structured trade execution |
| Market data | GBM simulator (default) or Massive API | Works with zero external dependencies |

### Market data subsystem (built)

Both data sources implement one abstract interface, so all downstream code is source-agnostic:

```
MarketDataSource (ABC)
├── SimulatorDataSource  →  GBM simulator (default, no API key needed)
└── MassiveDataSource    →  Polygon.io REST poller (when MASSIVE_API_KEY set)
        │
        ▼
   PriceCache (thread-safe, in-memory, version-counted)
        │
        ├──→ SSE stream endpoint (/api/stream/prices)
        ├──→ Portfolio valuation
        └──→ Trade execution
```

- **Strategy pattern** — both sources share the same ABC; producers write to the cache, consumers read
- **GBM with correlated moves** — Cholesky decomposition of a sector correlation matrix (tech 0.6, finance 0.5, cross-sector 0.3)
- **Random shock events** — small per-tick chance of a 2–5% move for visual drama
- **Version-based change detection** — the SSE layer pushes only when the cache changes

---

## Quick Start

> The full Docker app is not packaged yet. Today you can run the **market data demo** and the **backend test suite**. Docker instructions below reflect the target workflow.

### Run the market data demo

A live terminal dashboard of simulated prices (sparklines + flashing changes), rendered with Rich:

```bash
cd backend
uv sync
uv run market_data_demo.py
```

### Run the backend tests

```bash
cd backend
uv sync --dev
uv run pytest            # run all tests
uv run pytest -v         # verbose
uv run pytest --cov=app --cov-report=html   # with coverage
```

### Target Docker workflow (once packaged)

```bash
cp .env.example .env          # add your OPENROUTER_API_KEY
docker build -t finally .
docker run -v finally-data:/app/db -p 8000:8000 --env-file .env finally
# open http://localhost:8000
```

---

## Environment Variables

The backend reads `.env` from the project root. A `.env.example` should be copied to `.env` and filled in.

| Variable | Required | Description |
|---|---|---|
| `OPENROUTER_API_KEY` | Yes (for AI chat) | OpenRouter API key for the LLM assistant |
| `MASSIVE_API_KEY` | No | Massive (Polygon.io) key for real market data; omit to use the built-in simulator |
| `LLM_MOCK` | No | Set `true` for deterministic mock LLM responses (testing / CI) |

**Behavior**

- `MASSIVE_API_KEY` set and non-empty → real market data via the Massive REST API
- `MASSIVE_API_KEY` absent or empty → built-in GBM simulator (recommended default)
- `LLM_MOCK=true` → deterministic mock LLM responses, no API key needed

---

## Project Structure

```
finally/
├── frontend/                 # Next.js TypeScript project (static export)  [planned]
├── backend/                  # FastAPI uv project (Python)
│   ├── app/
│   │   ├── market/           # Market data subsystem (built)
│   │   │   ├── models.py     # PriceUpdate dataclass
│   │   │   ├── interface.py  # MarketDataSource abstract interface
│   │   │   ├── cache.py      # Thread-safe, version-counted price cache
│   │   │   ├── seed_prices.py# Seed prices, GBM params, correlation groups
│   │   │   ├── simulator.py  # GBM simulator + SimulatorDataSource
│   │   │   ├── massive_client.py # Polygon.io REST poller
│   │   │   ├── factory.py    # Selects source from MASSIVE_API_KEY
│   │   │   └── stream.py     # SSE endpoint factory
│   │   └── ...
│   ├── tests/market/         # Market data unit + integration tests
│   ├── market_data_demo.py   # Rich terminal demo
│   └── pyproject.toml
├── planning/                 # Project documentation and agent contracts
│   ├── PLAN.md               # Full specification
│   ├── MARKET_DATA_SUMMARY.md
│   └── archive/
├── scripts/                  # Start/stop helpers  [planned]
├── test/                     # Playwright E2E tests  [planned]
├── db/                       # SQLite volume mount (runtime)  [planned]
└── Dockerfile                # Multi-stage build (Node → Python)  [planned]
```

---

## Development

```bash
cd backend
uv sync --dev          # install deps (incl. dev tools)
uv run ruff check .    # lint
uv run ruff format .   # format
uv run pytest          # test
```

Conventions:

- Use `uv` for all Python work — `uv run …`, `uv add …` (never `pip`/`python3` directly)
- Python 3.12+, line length 100, Ruff for lint + format
- Keep modules, functions, and methods short and clearly named; prefer clear docstrings over inline comments

---

## Testing Strategy

- **Backend unit tests (pytest)** — market data math, simulator behavior, Massive response parsing, interface conformance, price cache. Portfolio, LLM, and API-route tests will be added as those components land.
- **Frontend unit tests** — component rendering, price-flash animation, watchlist CRUD (planned).
- **E2E tests (Playwright)** — fresh-start flow, watchlist add/remove, buy/sell, portfolio visualization, mocked AI chat, SSE reconnection. Run with `LLM_MOCK=true` for speed and determinism (planned).

---

## License

See [LICENSE](LICENSE).
