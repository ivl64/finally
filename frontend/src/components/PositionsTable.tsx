'use client';

import { fmtMoney, fmtPct, fmtQty, pnlColor } from '@/lib/format';
import type { LivePosition } from '@/lib/portfolio';

interface PositionsTableProps {
  positions: LivePosition[];
  onSelect?: (ticker: string) => void;
}

export default function PositionsTable({ positions, onSelect }: PositionsTableProps) {
  if (positions.length === 0) {
    return (
      <div data-testid="positions-table" className="px-3 py-4 text-xs text-gray-600">
        No open positions
      </div>
    );
  }

  return (
    <table data-testid="positions-table" className="w-full text-xs">
      <thead>
        <tr className="border-b border-border-muted text-[10px] uppercase text-gray-500">
          <th className="px-3 py-1 text-left font-medium">Ticker</th>
          <th className="px-3 py-1 text-right font-medium">Qty</th>
          <th className="px-3 py-1 text-right font-medium">Avg Cost</th>
          <th className="px-3 py-1 text-right font-medium">Price</th>
          <th className="px-3 py-1 text-right font-medium">Mkt Value</th>
          <th className="px-3 py-1 text-right font-medium">Unrl P&L</th>
          <th className="px-3 py-1 text-right font-medium">% Chg</th>
        </tr>
      </thead>
      <tbody>
        {positions.map((p) => (
          <tr
            key={p.ticker}
            onClick={() => onSelect?.(p.ticker)}
            className="border-b border-border-muted/60 hover:bg-bg-elevated cursor-pointer"
          >
            <td className="px-3 py-1 font-semibold text-gray-200">{p.ticker}</td>
            <td className="px-3 py-1 text-right tabular-nums">{fmtQty(p.quantity)}</td>
            <td className="px-3 py-1 text-right tabular-nums text-gray-400">
              {fmtMoney(p.avg_cost)}
            </td>
            <td className="px-3 py-1 text-right tabular-nums text-gray-100">
              {fmtMoney(p.current_price)}
            </td>
            <td className="px-3 py-1 text-right tabular-nums text-gray-300">
              {fmtMoney(p.market_value)}
            </td>
            <td className={`px-3 py-1 text-right tabular-nums ${pnlColor(p.unrealized_pnl)}`}>
              {fmtMoney(p.unrealized_pnl)}
            </td>
            <td className={`px-3 py-1 text-right tabular-nums ${pnlColor(p.pnl_percent)}`}>
              {fmtPct(p.pnl_percent)}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
