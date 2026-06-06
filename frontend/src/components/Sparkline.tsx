import type { PricePoint } from '@/hooks/usePriceStream';

interface SparklineProps {
  points: PricePoint[];
  width?: number;
  height?: number;
}

/** Minimal SVG sparkline; colored by overall direction across the window. */
export default function Sparkline({ points, width = 64, height = 22 }: SparklineProps) {
  if (points.length < 2) {
    return <svg width={width} height={height} aria-hidden />;
  }

  const prices = points.map((p) => p.price);
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  const range = max - min || 1;

  const stepX = width / (points.length - 1);
  const d = points
    .map((p, i) => {
      const x = i * stepX;
      const y = height - ((p.price - min) / range) * height;
      return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  const rising = prices[prices.length - 1] >= prices[0];
  const stroke = rising ? '#26a69a' : '#ef5350';

  return (
    <svg width={width} height={height} className="overflow-visible" aria-hidden>
      <path d={d} fill="none" stroke={stroke} strokeWidth={1.25} strokeLinejoin="round" />
    </svg>
  );
}
