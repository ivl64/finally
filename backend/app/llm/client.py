"""Call the LLM via OpenRouter/Cerebras (or return a deterministic mock)."""

from __future__ import annotations

import os

from litellm import completion

from .schema import ChatResponse

MODEL = "openrouter/openai/gpt-oss-120b"
EXTRA_BODY = {"provider": {"order": ["cerebras"]}}


def _mock_response() -> ChatResponse:
    """Deterministic response for LLM_MOCK=true (E2E tests, no API key)."""
    return ChatResponse(
        message="Mock response: portfolio looks good! I've bought 1 share of AAPL for you.",
        trades=[{"ticker": "AAPL", "side": "buy", "quantity": 1}],
        watchlist_changes=[],
    )


def is_mock() -> bool:
    return os.environ.get("LLM_MOCK", "").strip().lower() == "true"


def call_llm(messages: list[dict]) -> ChatResponse:
    """Send messages to the LLM and parse the structured ChatResponse.

    Returns a deterministic mock when LLM_MOCK=true. Otherwise calls
    OpenRouter with Cerebras inference and validates the JSON result.
    """
    if is_mock():
        return _mock_response()

    response = completion(
        model=MODEL,
        messages=messages,
        response_format=ChatResponse,
        reasoning_effort="low",
        extra_body=EXTRA_BODY,
        api_key=os.environ["OPENROUTER_API_KEY"],
    )
    content = response.choices[0].message.content
    return ChatResponse.model_validate_json(content)
