'use client';

import { useEffect, useRef, useState } from 'react';

interface PriceCellProps {
  price: number | null;
  className?: string;
}

/**
 * Displays a price and briefly flashes green (up) or red (down) when it
 * changes. The flash class is removed after the ~500ms CSS animation so it
 * can re-trigger on the next change.
 */
export default function PriceCell({ price, className = '' }: PriceCellProps) {
  const prevRef = useRef<number | null>(null);
  const [flash, setFlash] = useState<'flash-up' | 'flash-down' | ''>('');

  useEffect(() => {
    if (price === null) return;
    const prev = prevRef.current;
    if (prev !== null && price !== prev) {
      setFlash(price > prev ? 'flash-up' : 'flash-down');
      const t = setTimeout(() => setFlash(''), 500);
      prevRef.current = price;
      return () => clearTimeout(t);
    }
    prevRef.current = price;
  }, [price]);

  return (
    <span
      data-testid="price-cell"
      className={`inline-block rounded px-1 tabular-nums ${flash} ${className}`}
    >
      {price === null ? '--' : price.toFixed(2)}
    </span>
  );
}
