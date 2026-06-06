import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api } from '@/lib/api';
import type { WatchlistItem } from '@/lib/types';
import { useWatchlist } from './useWatchlist';

vi.mock('@/lib/api', () => ({
  api: { getWatchlist: vi.fn(), addWatch: vi.fn(), removeWatch: vi.fn() },
}));

const getMock = vi.mocked(api.getWatchlist);
const addMock = vi.mocked(api.addWatch);
const removeMock = vi.mocked(api.removeWatch);

function items(tickers: string[]): WatchlistItem[] {
  return tickers.map((ticker) => ({ ticker, price: null, change_percent: null }));
}

afterEach(() => vi.clearAllMocks());

describe('useWatchlist', () => {
  it('loads the initial watchlist', async () => {
    getMock.mockResolvedValueOnce(items(['AAPL', 'GOOGL']));
    const { result } = renderHook(() => useWatchlist());
    await waitFor(() => expect(result.current.tickers).toEqual(['AAPL', 'GOOGL']));
  });

  it('adds a ticker (uppercased) and refreshes state', async () => {
    getMock.mockResolvedValueOnce(items(['AAPL']));
    const { result } = renderHook(() => useWatchlist());
    await waitFor(() => expect(result.current.tickers).toEqual(['AAPL']));

    addMock.mockResolvedValueOnce(items(['AAPL', 'TSLA']));
    getMock.mockResolvedValueOnce(items(['AAPL', 'TSLA']));
    await act(async () => {
      await result.current.add('tsla');
    });

    expect(addMock).toHaveBeenCalledWith('TSLA');
    expect(result.current.tickers).toEqual(['AAPL', 'TSLA']);
  });

  it('removes a ticker and refreshes state', async () => {
    getMock.mockResolvedValueOnce(items(['AAPL', 'TSLA']));
    const { result } = renderHook(() => useWatchlist());
    await waitFor(() => expect(result.current.tickers).toEqual(['AAPL', 'TSLA']));

    removeMock.mockResolvedValueOnce(items(['AAPL']));
    getMock.mockResolvedValueOnce(items(['AAPL']));
    await act(async () => {
      await result.current.remove('TSLA');
    });

    expect(removeMock).toHaveBeenCalledWith('TSLA');
    expect(result.current.tickers).toEqual(['AAPL']);
  });
});
