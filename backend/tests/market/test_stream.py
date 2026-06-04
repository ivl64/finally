"""Tests for the SSE streaming endpoint."""

from __future__ import annotations

import json
from unittest.mock import MagicMock

import pytest

from app.market.cache import PriceCache
from app.market.stream import _generate_events, create_stream_router


def _make_request(disconnected_after: int = 999) -> MagicMock:
    """Return a mock Request whose is_disconnected() returns True after N calls."""
    request = MagicMock()
    request.client = MagicMock()
    request.client.host = "127.0.0.1"
    call_count = 0

    async def is_disconnected():
        nonlocal call_count
        call_count += 1
        return call_count > disconnected_after

    request.is_disconnected = is_disconnected
    return request


@pytest.mark.asyncio
class TestGenerateEvents:
    """Tests for the _generate_events async generator."""

    async def test_first_yield_is_retry_directive(self):
        """Generator must emit the SSE retry directive as its very first yield."""
        cache = PriceCache()
        request = _make_request(disconnected_after=0)  # Disconnect immediately

        events = []
        async for chunk in _generate_events(cache, request, interval=0.01):
            events.append(chunk)

        assert events[0] == "retry: 1000\n\n"

    async def test_stops_on_client_disconnect(self):
        """Generator should stop when is_disconnected() returns True."""
        cache = PriceCache()
        cache.update("AAPL", 190.0)
        # Allow one loop iteration, then disconnect
        request = _make_request(disconnected_after=1)

        events = []
        async for chunk in _generate_events(cache, request, interval=0.01):
            events.append(chunk)

        # Should have exited — not running forever
        assert len(events) >= 1  # At least the retry directive

    async def test_emits_event_when_version_changes(self):
        """Generator emits a data event when the cache version increments."""
        cache = PriceCache()
        cache.update("AAPL", 190.0)
        request = _make_request(disconnected_after=2)

        events = []
        async for chunk in _generate_events(cache, request, interval=0.01):
            events.append(chunk)

        data_events = [e for e in events if e.startswith("data:")]
        assert len(data_events) >= 1

    async def test_event_payload_shape(self):
        """Data events contain properly-shaped JSON for all cached tickers."""
        cache = PriceCache()
        cache.update("AAPL", 190.0)
        cache.update("GOOGL", 175.0)
        request = _make_request(disconnected_after=2)

        events = []
        async for chunk in _generate_events(cache, request, interval=0.01):
            events.append(chunk)

        data_events = [e for e in events if e.startswith("data:")]
        assert len(data_events) >= 1

        payload = json.loads(data_events[0][len("data: "):].strip())
        assert "AAPL" in payload
        assert "GOOGL" in payload

        aapl = payload["AAPL"]
        assert aapl["ticker"] == "AAPL"
        assert "price" in aapl
        assert "previous_price" in aapl
        assert "change" in aapl
        assert "change_percent" in aapl
        assert "direction" in aapl
        assert "timestamp" in aapl

    async def test_no_event_emitted_when_version_unchanged(self):
        """Generator does not re-emit if the cache version has not changed."""
        cache = PriceCache()
        cache.update("AAPL", 190.0)

        # Track version to simulate no further updates
        call_count = 0

        async def is_disconnected():
            nonlocal call_count
            call_count += 1
            # Disconnect after enough iterations to check for extra events
            return call_count > 4

        request = MagicMock()
        request.client = MagicMock()
        request.client.host = "127.0.0.1"
        request.is_disconnected = is_disconnected

        events = []
        async for chunk in _generate_events(cache, request, interval=0.01):
            events.append(chunk)

        # Version never changed after initial seed → only one data event
        data_events = [e for e in events if e.startswith("data:")]
        assert len(data_events) == 1

    async def test_emits_new_event_when_price_updated(self):
        """Generator emits a second event after the cache is updated externally."""
        cache = PriceCache()
        cache.update("AAPL", 190.0)

        request = MagicMock()
        request.client = MagicMock()
        request.client.host = "127.0.0.1"
        call_count = 0

        async def is_disconnected():
            nonlocal call_count
            call_count += 1
            if call_count == 3:
                # Inject a price update between iterations
                cache.update("AAPL", 191.0)
            return call_count > 5

        request.is_disconnected = is_disconnected

        events = []
        async for chunk in _generate_events(cache, request, interval=0.01):
            events.append(chunk)

        data_events = [e for e in events if e.startswith("data:")]
        assert len(data_events) >= 2

    async def test_empty_cache_emits_no_data_events(self):
        """Generator does not emit data events when the cache is empty."""
        cache = PriceCache()
        request = _make_request(disconnected_after=2)

        events = []
        async for chunk in _generate_events(cache, request, interval=0.01):
            events.append(chunk)

        data_events = [e for e in events if e.startswith("data:")]
        assert len(data_events) == 0

    async def test_handles_cancelled_error_cleanly(self):
        """Generator exits cleanly when the task is cancelled."""
        cache = PriceCache()
        cache.update("AAPL", 190.0)

        async def never_disconnects():
            return False

        request = MagicMock()
        request.client = MagicMock()
        request.client.host = "127.0.0.1"
        request.is_disconnected = never_disconnects

        async def consume_and_cancel():
            collected = []
            gen = _generate_events(cache, request, interval=0.05)
            async for chunk in gen:
                collected.append(chunk)
                if len(collected) >= 2:
                    await gen.aclose()
                    break
            return collected

        events = await consume_and_cancel()
        assert events[0] == "retry: 1000\n\n"


class TestCreateStreamRouter:
    """Tests for the create_stream_router factory."""

    def test_returns_new_router_each_call(self):
        """Each call to create_stream_router returns a distinct router instance."""
        cache = PriceCache()
        router1 = create_stream_router(cache)
        router2 = create_stream_router(cache)
        assert router1 is not router2

    def test_router_has_prices_route(self):
        """The returned router exposes GET /api/stream/prices."""
        cache = PriceCache()
        router = create_stream_router(cache)
        paths = [r.path for r in router.routes]
        assert "/api/stream/prices" in paths

    def test_router_prefix(self):
        """The router is mounted at /api/stream."""
        cache = PriceCache()
        router = create_stream_router(cache)
        assert router.prefix == "/api/stream"
