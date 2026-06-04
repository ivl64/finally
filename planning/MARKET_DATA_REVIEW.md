# Market Data Backend — Code Review

**Date:** 2026-06-04  
**Scope:** `backend/app/market/` (8 modules) + `backend/tests/market/` (6 test modules, 73 tests)  
**Verdict:** Good foundation. Passes all tests. Two bugs and one significant gap to address before building on top of this.

---

## Test Results

```
73 passed in 2.55s
Lint: all checks passed (ruff)
```

All 73 tests pass cleanly on Python 3.13.7. No flaky tests observed. Lint is clean.

---

## Coverage

```
app/market/__init__.py        100%
app/market/cache.py           100%
app/market/factory.py         100%
app/market/interface.py       100%
app/market/models.py          100%
app/market/seed_prices.py     100%
app/market/simulator.py        98%   (lines 149, 268-269)
app/market/massive_client.py   94%   (lines 85-87, 125)
app/market/stream.py           33%   (lines 26-48, 62-87)
─────────────────────────────────────
TOTAL                          91%
```

The low coverage on `stream.py` is the most significant gap — the entire SSE route and event generator have no test coverage.

---

## Bugs

### Bug 1 — Falsy timestamp zero in `PriceCache.update()` (medium)

**File:** `cache.py`, line 30

```python
ts = timestamp or time.time()
```

`timestamp` is typed as `float | None = None`. The intent is to fall back to `time.time()` only when `None` is passed. However, `0.0 or time.time()` evaluates to `time.time()` because `0.0` is falsy in Python. A timestamp of Unix epoch (`0.0`) would silently be replaced with the current time.

This is unlikely to be triggered in production (real stock prices don't have epoch timestamps) but it violates the contract and is a latent bug for tests or edge cases.

**Fix:**
```python
ts = timestamp if timestamp is not None else time.time()
```

### Bug 2 — Module-level router in `stream.py` causes duplicate routes on repeated calls (low, but blocks future use)

**File:** `stream.py`, lines 17 and 20-26

```python
router = APIRouter(prefix="/api/stream", tags=["streaming"])  # module-level

def create_stream_router(price_cache: PriceCache) -> APIRouter:
    @router.get("/prices")           # registers on the shared module-level router
    async def stream_prices(...):
        ...
    return router
```

`create_stream_router` is a factory that looks like it creates a fresh router, but it actually registers routes on a module-level singleton. Calling it twice (which can happen in tests or if the app reinitialises) registers `/api/stream/prices` twice on the same router. FastAPI will serve both handlers and the behaviour is undefined.

**Fix:** create the router inside the factory:
```python
def create_stream_router(price_cache: PriceCache) -> APIRouter:
    router = APIRouter(prefix="/api/stream", tags=["streaming"])

    @router.get("/prices")
    async def stream_prices(request: Request) -> StreamingResponse:
        ...

    return router
```

---

## Issues

### Issue 1 — `stream.py` has no functional tests (33% coverage)

The SSE generator (`_generate_events`) and the FastAPI route itself are completely untested. The following behaviours have no test coverage:

- Version-based change detection (the `last_version` guard)
- The `retry: 1000\n\n` initial directive being sent
- Client disconnect detection stopping the generator
- `asyncio.CancelledError` handling
- The shape and content of the SSE payload

This is the highest-risk gap because the SSE stream is the most time-sensitive, stateful part of the system. A bug here (e.g., sending stale data, never detecting disconnects) would be invisible until manual testing.

Recommended minimum additions:
- Test that `_generate_events` yields `retry: 1000\n\n` first
- Test that version change → event emitted, no version change → no event
- Test that a mocked `request.is_disconnected()` returning `True` stops the generator

### Issue 2 — Ticker normalisation inconsistency between `SimulatorDataSource` and `MassiveDataSource`

**File:** `massive_client.py` lines 67, 73 vs `simulator.py` lines 242, 252

`MassiveDataSource.add_ticker()` and `remove_ticker()` both call `.upper().strip()` on the input ticker. `SimulatorDataSource` does neither. If the watchlist API sends a lowercase ticker (e.g. `"aapl"`) to the simulator, it will be stored as `"aapl"`, which will not match the seed prices (`SEED_PRICES["AAPL"]`) and will get a random $50–$300 seed price instead.

**Fix:** Apply normalisation in the watchlist API route before calling either data source, or add it to `SimulatorDataSource.add_ticker()` to match `MassiveDataSource`.

### Issue 3 — `PriceCache.remove()` does not increment the version counter

**File:** `cache.py`, lines 59-62

When a ticker is removed from the cache (e.g., user removes it from watchlist), the version counter is not bumped. The SSE generator uses the version counter to decide whether to emit an event. This means the SSE stream will continue to include the removed ticker in its next emission until the next price update naturally excludes it.

In practice this is a ≤500ms delay (the next simulator tick), so it is a minor timing issue not a correctness bug. Worth documenting so the frontend developer is not confused when they see a removed ticker briefly persist in one more SSE event.

If an immediate removal guarantee is wanted, add `self._version += 1` inside `PriceCache.remove()`.

### Issue 4 — `_rebuild_cholesky` has no protection against non-positive-definite matrices

**File:** `simulator.py`, lines 154-172

`np.linalg.cholesky(corr)` will raise `LinAlgError` if the correlation matrix is not positive definite. For the fixed default tickers this is not a problem (the matrix with correlations 0.3–0.6 is well-conditioned). However, dynamically added tickers all get `CROSS_GROUP_CORR = 0.3` pairwise correlations. With many tickers at similar correlations, near-singularity is theoretically possible.

This path is unhandled — an exception in `_rebuild_cholesky` would propagate through `add_ticker` and crash the watchlist endpoint. A `try/except LinAlgError` with a fallback to an identity matrix (uncorrelated moves) would make this robust.

---

## Inaccuracy in Planning Documentation

`planning/MARKET_DATA_SUMMARY.md` describes a `test_concurrent_updates_are_consistent` test that checks thread safety under concurrent writes. **This test does not exist** in the actual `tests/market/test_cache.py`. The test file has 13 tests, none of which use `threading`. The claim in the summary that "100% coverage of cache.py" was achieved through this test is accurate (coverage is 100%), but the thread-safety scenario is not directly exercised.

This is not a code bug but the documentation is misleading. Recommend removing the example from the summary or adding the actual concurrent test.

---

## What is Working Well

**Architecture is sound.** The strategy pattern (single `MarketDataSource` ABC, two implementations, one `PriceCache`) is well-executed. Downstream code genuinely only touches the cache — the boundary is clean and will make future integration straightforward.

**`PriceCache` design is correct.** Using `threading.Lock` (not `asyncio.Lock`) is the right choice for a cache that is written by asyncio tasks and potentially read by synchronous FastAPI path handlers.

**`GBMSimulator` is well-implemented.** The GBM math is correct. The Cholesky correlation approach produces visually convincing correlated moves. Seed prices, drift, and volatility parameters are well-calibrated. The `step()` method is clean and fast.

**Error handling in `MassiveDataSource` is production-quality.** Malformed snapshots are skipped per-ticker without failing the whole poll. API errors are logged and retried without crashing the loop. The synchronous `RESTClient` is correctly wrapped in `asyncio.to_thread`.

**Test quality is high.** Tests are well-named, focused, and cover realistic edge cases (duplicate tickers, empty start, idempotent stop, malformed snapshots, error resilience). Mock setup in `test_massive.py` is clean and the `_make_snapshot` helper reduces boilerplate.

**`SimulatorDataSource` seeds the cache immediately on `start()`**, so SSE has valid data before the first loop tick. This is a good detail that prevents a blank watchlist on first connection.

---

## Summary of Required Actions

| Priority | Item | File |
|----------|------|------|
| **Fix** | `timestamp or time.time()` falsy zero bug | `cache.py:30` |
| **Fix** | Module-level router in `create_stream_router` causes duplicate routes | `stream.py:17` |
| **Add** | Tests for `_generate_events` — version detection, disconnect, payload shape | new test file |
| **Fix** | Ticker normalisation in `SimulatorDataSource` to match `MassiveDataSource` | `simulator.py:242,252` |
| **Note** | `remove()` doesn't bump version — document or fix | `cache.py:59` |
| **Harden** | Wrap `_rebuild_cholesky` in try/except for LinAlgError | `simulator.py:154` |
| **Docs** | Remove or implement the claimed concurrent test in `MARKET_DATA_SUMMARY.md` | planning doc |
