'use client';

import { fmtPct } from '@/lib/format';
import type { LivePosition } from '@/lib/portfolio';

/** Background color scaled by P&L %: green for gains, red for losses. */
function tileColor(pct: number | null): string {
  if (pct === null || pct === 0) return 'rgba(110, 118, 129, 0.25)';
  const intensity = Math.min(Math.abs(pct) / 5, 1); // saturate at ±5%
  const alpha = 0.2 + intensity * 0.6;
  return pct > 0 ? `rgba(38, 166, 154, ${alpha})` : `rgba(239, 83, 80, ${alpha})`;
}

interface HeatmapProps {
  positions: LivePosition[];
  onSelect?: (ticker: string) => void;
}

export default function Heatmap({ positions, onSelect }: HeatmapProps) {
  const sized = positions.filter((p) => p.weight > 0);
  if (sized.length === 0) {
    return (
      <div
        data-testid="portfolio-heatmap"
        className="flex h-full items-center justify-center text-xs text-gray-600"
      >
        No positions
      </div>
    );
  }

  return (
    <div data-testid="portfolio-heatmap" className="flex h-full w-full flex-wrap gap-0.5 p-0.5">
      {sized.map((p) => (
        <button
          key={p.ticker}
          type="button"
          onClick={() => onSelect?.(p.ticker)}
          style={{ flexGrow: p.weight, flexBasis: `${Math.max(p.weight * 100, 18)}%`, backgroundColor: tileColor(p.pnl_percent) }}
          className="flex min-h-[44px] flex-col items-center justify-center overflow-hidden rounded border border-border-muted px-1 text-center transition-transform hover:scale-[1.02]"
        >
          <span className="text-xs font-bold text-gray-100">{p.ticker}</span>
          <span className="text-[10px] tabular-nums text-gray-200">{fmtPct(p.pnl_percent)}</span>
        </button>
      ))}
    </div>
  );
}
