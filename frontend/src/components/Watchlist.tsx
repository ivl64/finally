'use client';

import { useState } from 'react';
import type { PriceStream } from '@/hooks/usePriceStream';
import PriceCell from './PriceCell';
import Sparkline from './Sparkline';

interface WatchlistProps {
  tickers: string[];
  stream: PriceStream;
  selected: string | null;
  onSelect: (ticker: string) => void;
  onAdd: (ticker: string) => void;
  onRemove: (ticker: string) => void;
}

export default function Watchlist({
  tickers,
  stream,
  selected,
  onSelect,
  onAdd,
  onRemove,
}: WatchlistProps) {
  const { prices, history } = stream;
  const [draft, setDraft] = useState('');

  function submitAdd() {
    const t = draft.trim().toUpperCase();
    if (!t) return;
    onAdd(t);
    setDraft('');
  }

  return (
    <div className="flex flex-col">
      <div className="flex items-center gap-2 border-b border-border-muted px-3 py-2">
        <input
          data-testid="add-ticker-input"
          aria-label="Add ticker"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && submitAdd()}
          placeholder="Add ticker"
          className="w-full rounded border border-border bg-bg-base px-2 py-1 text-xs uppercase text-gray-100 placeholder:text-gray-600 focus:border-accent-blue focus:outline-none"
        />
        <button
          data-testid="add-ticker-button"
          type="button"
          onClick={submitAdd}
          className="rounded bg-accent-blue px-2 py-1 text-xs font-semibold text-white hover:opacity-90"
        >
          Add
        </button>
      </div>

      <div className="grid grid-cols-[1fr_auto_auto_auto_auto] gap-x-3 border-b border-border-muted px-3 py-1 text-[10px] uppercase text-gray-500">
        <span>Ticker</span>
        <span className="text-right">Last</span>
        <span className="text-right">Chg%</span>
        <span className="text-right">Trend</span>
        <span />
      </div>

      {tickers.length === 0 && (
        <div className="px-3 py-4 text-xs text-gray-600">No tickers watched</div>
      )}

      {tickers.map((ticker) => {
        const update = prices[ticker];
        const changePct = update?.change_percent ?? null;
        const pctColor =
          changePct === null
            ? 'text-gray-500'
            : changePct > 0
              ? 'text-up'
              : changePct < 0
                ? 'text-down'
                : 'text-gray-400';
        const isSelected = ticker === selected;

        return (
          <div
            key={ticker}
            onClick={() => onSelect(ticker)}
            className={`grid cursor-pointer grid-cols-[1fr_auto_auto_auto_auto] items-center gap-x-3 border-b border-border-muted px-3 py-1.5 text-left text-xs transition-colors hover:bg-bg-elevated ${
              isSelected ? 'bg-bg-elevated' : ''
            }`}
          >
            <span className={`font-semibold ${isSelected ? 'text-accent-yellow' : 'text-gray-200'}`}>
              {ticker}
            </span>
            <PriceCell price={update?.price ?? null} className="text-right text-gray-100" />
            <span className={`text-right tabular-nums ${pctColor}`}>
              {changePct === null ? '--' : `${changePct > 0 ? '+' : ''}${changePct.toFixed(2)}%`}
            </span>
            <span className="flex justify-end">
              <Sparkline points={history[ticker] ?? []} />
            </span>
            <button
              data-testid={`remove-ticker-${ticker}`}
              aria-label={`Remove ${ticker}`}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onRemove(ticker);
              }}
              className="text-gray-600 hover:text-down"
            >
              ×
            </button>
          </div>
        );
      })}
    </div>
  );
}
