"""Build the message list sent to the LLM: system prompt, portfolio context, history."""

from __future__ import annotations

SYSTEM_PROMPT = (
    "You are FinAlly, an AI trading assistant inside a simulated trading workstation. "
    "The user trades a virtual portfolio with fake money. "
    "Analyze portfolio composition, risk concentration, and P&L. Suggest trades with "
    "brief reasoning. Execute trades when the user asks or agrees, and manage their "
    "watchlist proactively. Be concise and data-driven.\n\n"
    "You MUST respond with a JSON object matching this schema:\n"
    '{"message": string, '
    '"trades": [{"ticker": string, "side": "buy"|"sell", "quantity": number}], '
    '"watchlist_changes": [{"ticker": string, "action": "add"|"remove"}]}\n'
    "`message` is the conversational text shown to the user. Include `trades` only for "
    "orders to execute now; `watchlist_changes` only for watchlist edits. Use empty "
    "arrays when there is nothing to do. Quantities are share counts (fractional allowed)."
)


def _format_portfolio(portfolio: dict, watchlist: list[dict]) -> str:
    """Compact, readable snapshot of the user's current state for the LLM."""
    lines = [
        f"Cash: ${portfolio['cash_balance']:.2f}",
        f"Total portfolio value: ${portfolio['total_value']:.2f}",
    ]
    positions = portfolio["positions"]
    if positions:
        lines.append("Positions:")
        for p in positions:
            price = f"${p['current_price']:.2f}" if p["current_price"] is not None else "n/a"
            pnl = f"${p['unrealized_pnl']:.2f}" if p["unrealized_pnl"] is not None else "n/a"
            pct = f"{p['pnl_percent']:.2f}%" if p["pnl_percent"] is not None else "n/a"
            lines.append(
                f"  {p['ticker']}: {p['quantity']} @ avg ${p['avg_cost']:.2f}, "
                f"now {price}, P&L {pnl} ({pct})"
            )
    else:
        lines.append("Positions: none")

    if watchlist:
        items = []
        for w in watchlist:
            price = f"${w['price']:.2f}" if w.get("price") is not None else "n/a"
            items.append(f"{w['ticker']} {price}")
        lines.append("Watchlist: " + ", ".join(items))
    else:
        lines.append("Watchlist: empty")
    return "\n".join(lines)


def build_messages(
    portfolio: dict,
    watchlist: list[dict],
    history: list[dict],
    user_message: str,
) -> list[dict]:
    """Assemble system prompt + portfolio context + recent history + new message."""
    context = "Current portfolio state:\n" + _format_portfolio(portfolio, watchlist)
    messages: list[dict] = [
        {"role": "system", "content": SYSTEM_PROMPT},
        {"role": "system", "content": context},
    ]
    for msg in history:
        messages.append({"role": msg["role"], "content": msg["content"]})
    messages.append({"role": "user", "content": user_message})
    return messages
