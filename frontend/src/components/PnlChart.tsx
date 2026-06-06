'use client';

import { useEffect, useRef } from 'react';
import {
  createChart,
  LineSeries,
  type IChartApi,
  type ISeriesApi,
  type UTCTimestamp,
} from 'lightweight-charts';
import type { PortfolioSnapshot } from '@/lib/types';

function toLineData(snapshots: PortfolioSnapshot[]) {
  const byTime = new Map<number, number>();
  for (const s of snapshots) {
    const t = Math.floor(new Date(s.recorded_at).getTime() / 1000);
    byTime.set(t, s.total_value);
  }
  return [...byTime.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([time, value]) => ({ time: time as UTCTimestamp, value }));
}

export default function PnlChart({ snapshots }: { snapshots: PortfolioSnapshot[] }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const seriesRef = useRef<ISeriesApi<'Line'> | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const chart = createChart(container, {
      layout: {
        background: { color: 'transparent' },
        textColor: '#8b949e',
        fontFamily: 'ui-monospace, monospace',
        attributionLogo: false,
      },
      grid: { vertLines: { color: '#21262d' }, horzLines: { color: '#21262d' } },
      rightPriceScale: { borderColor: '#30363d' },
      timeScale: { borderColor: '#30363d', timeVisible: true },
      handleScroll: false,
      handleScale: false,
      autoSize: true,
    });

    const series = chart.addSeries(LineSeries, { color: '#ecad0a', lineWidth: 2 });
    chartRef.current = chart;
    seriesRef.current = series;

    return () => {
      chart.remove();
      chartRef.current = null;
      seriesRef.current = null;
    };
  }, []);

  useEffect(() => {
    const series = seriesRef.current;
    if (!series) return;
    series.setData(toLineData(snapshots));
    chartRef.current?.timeScale().fitContent();
  }, [snapshots]);

  return (
    <div data-testid="pnl-chart" className="relative h-full w-full">
      {snapshots.length === 0 && (
        <div className="absolute inset-0 flex items-center justify-center text-xs text-gray-600">
          No history yet
        </div>
      )}
      <div ref={containerRef} className="h-full w-full" />
    </div>
  );
}
