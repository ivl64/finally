'use client';

import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/api';

/** Fetches and mutates the watchlist tickers from the backend. */
export function useWatchlist() {
  const [tickers, setTickers] = useState<string[]>([]);

  const refresh = useCallback(async () => {
    try {
      const items = await api.getWatchlist();
      setTickers(items.map((i) => i.ticker));
    } catch {
      /* backend may not be up yet; keep prior list */
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const add = useCallback(
    async (ticker: string) => {
      await api.addWatch(ticker.toUpperCase());
      await refresh();
    },
    [refresh],
  );

  const remove = useCallback(
    async (ticker: string) => {
      await api.removeWatch(ticker);
      await refresh();
    },
    [refresh],
  );

  return { tickers, refresh, add, remove };
}
