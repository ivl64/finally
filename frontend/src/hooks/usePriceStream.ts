'use client';

import { useEffect, useRef, useState } from 'react';
import { API_BASE } from '@/lib/config';
import type { ConnectionStatus, PriceMap, PriceUpdate } from '@/lib/types';

/** One accumulated price point for sparklines / charts. */
export interface PricePoint {
  time: number; // unix seconds
  price: number;
}

const MAX_HISTORY = 600; // ~5 min at 500ms cadence

export interface PriceStream {
  prices: PriceMap;
  history: Record<string, PricePoint[]>;
  status: ConnectionStatus;
}

/**
 * Subscribes to the SSE price stream and accumulates per-ticker history
 * since page load. EventSource auto-reconnects; we reflect that in `status`.
 */
export function usePriceStream(): PriceStream {
  const [prices, setPrices] = useState<PriceMap>({});
  const [status, setStatus] = useState<ConnectionStatus>('reconnecting');
  const historyRef = useRef<Record<string, PricePoint[]>>({});
  const [history, setHistory] = useState<Record<string, PricePoint[]>>({});

  useEffect(() => {
    const source = new EventSource(`${API_BASE}/api/stream/prices`);

    source.onopen = () => setStatus('connected');

    source.onerror = () => {
      // EventSource retries automatically; CLOSED means it gave up.
      setStatus(source.readyState === EventSource.CLOSED ? 'disconnected' : 'reconnecting');
    };

    source.onmessage = (event) => {
      let map: PriceMap;
      try {
        map = JSON.parse(event.data) as PriceMap;
      } catch {
        return;
      }
      setStatus('connected');
      setPrices(map);

      const hist = historyRef.current;
      for (const update of Object.values(map) as PriceUpdate[]) {
        const points = hist[update.ticker] ?? (hist[update.ticker] = []);
        points.push({ time: update.timestamp, price: update.price });
        if (points.length > MAX_HISTORY) points.shift();
      }
      setHistory({ ...hist });
    };

    return () => source.close();
  }, []);

  return { prices, history, status };
}
