'use client';

import { useEffect, useRef } from 'react';
import {
  AreaSeries,
  createChart,
  type IChartApi,
  type ISeriesApi,
  type UTCTimestamp,
} from 'lightweight-charts';
import type { PricePoint } from '@/hooks/usePriceStream';

interface MainChartProps {
  ticker: string | null;
  points: PricePoint[];
}

/** Dedupe to one point per second (chart requires ascending, unique times). */
function toLineData(points: PricePoint[]) {
  const byTime = new Map<number, number>();
  for (const p of points) byTime.set(Math.floor(p.time), p.price);
  return [...byTime.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([time, value]) => ({ time: time as UTCTimestamp, value }));
}

export default function MainChart({ ticker, points }: MainChartProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const seriesRef = useRef<ISeriesApi<'Area'> | null>(null);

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
      grid: {
        vertLines: { color: '#21262d' },
        horzLines: { color: '#21262d' },
      },
      rightPriceScale: { borderColor: '#30363d' },
      timeScale: { borderColor: '#30363d', timeVisible: true, secondsVisible: true },
      crosshair: { mode: 0 },
      autoSize: true,
    });

    const series = chart.addSeries(AreaSeries, {
      lineColor: '#209dd7',
      topColor: 'rgba(32, 157, 215, 0.35)',
      bottomColor: 'rgba(32, 157, 215, 0.02)',
      lineWidth: 2,
    });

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
    series.setData(toLineData(points));
    chartRef.current?.timeScale().fitContent();
  }, [points]);

  return (
    <div className="relative h-full w-full">
      {ticker ? (
        <span className="absolute left-3 top-2 z-10 text-sm font-bold text-accent-yellow">
          {ticker}
        </span>
      ) : (
        <div className="flex h-full items-center justify-center text-xs text-gray-600">
          Select a ticker
        </div>
      )}
      <div ref={containerRef} className="h-full w-full" />
    </div>
  );
}
