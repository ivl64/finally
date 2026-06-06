'use client';

import { useEffect, useMemo, useState } from 'react';
import { usePriceStream } from '@/hooks/usePriceStream';
import { usePortfolio } from '@/hooks/usePortfolio';
import { useWatchlist } from '@/hooks/useWatchlist';
import { fmtMoney } from '@/lib/format';
import { derivePositions, liveTotalValue } from '@/lib/portfolio';
import ChatPanel from './ChatPanel';
import ConnectionDot from './ConnectionDot';
import Heatmap from './Heatmap';
import MainChart from './MainChart';
import Panel from './Panel';
import PnlChart from './PnlChart';
import PositionsTable from './PositionsTable';
import TradeBar from './TradeBar';
import Watchlist from './Watchlist';

export default function Terminal() {
  const stream = usePriceStream();
  const { tickers, refresh: refreshWatchlist, add: addTicker, remove: removeTicker } = useWatchlist();
  const { portfolio, history, refresh: refreshPortfolio } = usePortfolio();
  const [selected, setSelected] = useState<string | null>(null);
  const [chatCollapsed, setChatCollapsed] = useState(false);

  useEffect(() => {
    if (!selected && tickers.length > 0) setSelected(tickers[0]);
  }, [tickers, selected]);

  const positions = useMemo(
    () => derivePositions(portfolio, stream.prices),
    [portfolio, stream.prices],
  );
  const totalValue = useMemo(
    () => liveTotalValue(portfolio, stream.prices),
    [portfolio, stream.prices],
  );

  function refreshAll() {
    refreshPortfolio();
    refreshWatchlist();
  }

  return (
    <div className="flex h-screen flex-col bg-bg-base text-gray-200">
      <header className="flex shrink-0 items-center justify-between border-b border-border bg-bg-panel px-4 py-2">
        <div className="flex items-center gap-2">
          <span className="text-lg font-bold tracking-tight text-accent-yellow">FinAlly</span>
          <span className="text-[11px] uppercase tracking-widest text-gray-500">
            AI Trading Workstation
          </span>
        </div>
        <div className="flex items-center gap-6 text-sm">
          <div className="flex flex-col items-end leading-tight">
            <span className="text-[10px] uppercase text-gray-500">Portfolio</span>
            <span className="font-semibold text-gray-100">{fmtMoney(totalValue)}</span>
          </div>
          <div className="flex flex-col items-end leading-tight">
            <span className="text-[10px] uppercase text-gray-500">Cash</span>
            <span data-testid="cash-balance" className="font-semibold text-gray-100">
              {fmtMoney(portfolio?.cash_balance ?? null)}
            </span>
          </div>
          <ConnectionDot status={stream.status} />
        </div>
      </header>

      <div className="flex min-h-0 flex-1 gap-2 p-2">
        <Panel title="Watchlist" className="w-72 shrink-0">
          <Watchlist
            tickers={tickers}
            stream={stream}
            selected={selected}
            onSelect={setSelected}
            onAdd={addTicker}
            onRemove={removeTicker}
          />
        </Panel>

        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <Panel title="Chart" className="min-h-0 flex-[3]">
            <MainChart ticker={selected} points={selected ? (stream.history[selected] ?? []) : []} />
          </Panel>

          <div className="flex min-h-0 flex-[2] gap-2">
            <Panel title="Positions" className="min-w-0 flex-[2]">
              <div className="flex h-full flex-col">
                <div className="min-h-0 flex-1 overflow-auto">
                  <PositionsTable positions={positions} onSelect={setSelected} />
                </div>
                <TradeBar defaultTicker={selected} onTraded={refreshPortfolio} />
              </div>
            </Panel>
            <Panel title="Portfolio Heatmap" className="min-w-0 flex-1">
              <Heatmap positions={positions} onSelect={setSelected} />
            </Panel>
            <Panel title="P&L" className="min-w-0 flex-1">
              <PnlChart snapshots={history} />
            </Panel>
          </div>
        </div>

        <ChatPanel
          collapsed={chatCollapsed}
          onToggle={() => setChatCollapsed((c) => !c)}
          onActions={refreshAll}
        />
      </div>
    </div>
  );
}
