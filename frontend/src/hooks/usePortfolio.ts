'use client';

import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/api';
import type { Portfolio, PortfolioSnapshot } from '@/lib/types';

const POLL_MS = 5000;

/** Fetches portfolio + value history; polls every 5s and exposes a manual refresh. */
export function usePortfolio() {
  const [portfolio, setPortfolio] = useState<Portfolio | null>(null);
  const [history, setHistory] = useState<PortfolioSnapshot[]>([]);

  const refresh = useCallback(async () => {
    try {
      const [p, h] = await Promise.all([api.getPortfolio(), api.getPortfolioHistory()]);
      setPortfolio(p);
      setHistory(h);
    } catch {
      /* backend may be briefly unavailable; keep prior state */
    }
  }, []);

  useEffect(() => {
    refresh();
    const id = setInterval(refresh, POLL_MS);
    return () => clearInterval(id);
  }, [refresh]);

  return { portfolio, history, refresh };
}
