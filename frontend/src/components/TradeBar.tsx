'use client';

import { useState } from 'react';
import { api } from '@/lib/api';
import type { TradeRequest } from '@/lib/types';

interface TradeBarProps {
  defaultTicker?: string | null;
  onTraded: () => void;
}

export default function TradeBar({ defaultTicker, onTraded }: TradeBarProps) {
  const [ticker, setTicker] = useState('');
  const [quantity, setQuantity] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const effectiveTicker = (ticker || defaultTicker || '').toUpperCase();

  async function submit(side: TradeRequest['side']) {
    const qty = Number(quantity);
    if (!effectiveTicker || !Number.isFinite(qty) || qty <= 0) {
      setError('Enter a ticker and a positive quantity');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await api.trade({ ticker: effectiveTicker, quantity: qty, side });
      setQuantity('');
      onTraded();
    } catch {
      setError(`${side === 'buy' ? 'Buy' : 'Sell'} failed (check funds / shares)`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex items-center gap-2 border-t border-border-muted bg-bg-panel px-3 py-2">
      <input
        data-testid="trade-ticker"
        aria-label="Ticker"
        value={ticker}
        onChange={(e) => setTicker(e.target.value)}
        placeholder={defaultTicker ?? 'TICKER'}
        className="w-24 rounded border border-border bg-bg-base px-2 py-1 text-xs uppercase text-gray-100 placeholder:text-gray-600 focus:border-accent-blue focus:outline-none"
      />
      <input
        data-testid="trade-quantity"
        aria-label="Quantity"
        value={quantity}
        onChange={(e) => setQuantity(e.target.value)}
        placeholder="QTY"
        inputMode="decimal"
        className="w-20 rounded border border-border bg-bg-base px-2 py-1 text-xs text-gray-100 placeholder:text-gray-600 focus:border-accent-blue focus:outline-none"
      />
      <button
        data-testid="buy-button"
        type="button"
        disabled={busy}
        onClick={() => submit('buy')}
        className="rounded bg-accent-blue px-3 py-1 text-xs font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
      >
        Buy
      </button>
      <button
        data-testid="sell-button"
        type="button"
        disabled={busy}
        onClick={() => submit('sell')}
        className="rounded bg-accent-purple px-3 py-1 text-xs font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
      >
        Sell
      </button>
      {error && <span className="text-[11px] text-down">{error}</span>}
    </div>
  );
}
