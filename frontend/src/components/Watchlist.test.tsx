import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { PriceStream } from '@/hooks/usePriceStream';
import Watchlist from './Watchlist';

const stream: PriceStream = {
  status: 'connected',
  prices: {
    AAPL: {
      ticker: 'AAPL',
      price: 190.25,
      previous_price: 190,
      timestamp: 0,
      change: 0.25,
      change_percent: 1.32,
      direction: 'up',
    },
  },
  history: { AAPL: [{ time: 1, price: 189 }, { time: 2, price: 190.25 }] },
};

function setup(overrides = {}) {
  const props = {
    tickers: ['AAPL', 'TSLA'],
    stream,
    selected: 'AAPL',
    onSelect: vi.fn(),
    onAdd: vi.fn(),
    onRemove: vi.fn(),
    ...overrides,
  };
  render(<Watchlist {...props} />);
  return props;
}

describe('Watchlist', () => {
  it('renders watched tickers with live price and change %', () => {
    setup();
    expect(screen.getByText('AAPL')).toBeInTheDocument();
    expect(screen.getByText('TSLA')).toBeInTheDocument();
    expect(screen.getByText('190.25')).toBeInTheDocument();
    expect(screen.getByText('+1.32%')).toBeInTheDocument();
  });

  it('shows an empty state when no tickers are watched', () => {
    setup({ tickers: [] });
    expect(screen.getByText(/no tickers watched/i)).toBeInTheDocument();
  });

  it('calls onSelect when a row is clicked', async () => {
    const props = setup();
    await userEvent.click(screen.getByText('TSLA'));
    expect(props.onSelect).toHaveBeenCalledWith('TSLA');
  });

  it('adds a ticker via the input + button', async () => {
    const props = setup();
    await userEvent.type(screen.getByTestId('add-ticker-input'), 'nvda');
    await userEvent.click(screen.getByTestId('add-ticker-button'));
    expect(props.onAdd).toHaveBeenCalledWith('NVDA'); // uppercased
  });

  it('removes a ticker via its remove button without selecting the row', async () => {
    const props = setup();
    await userEvent.click(screen.getByTestId('remove-ticker-AAPL'));
    expect(props.onRemove).toHaveBeenCalledWith('AAPL');
    expect(props.onSelect).not.toHaveBeenCalled(); // stopPropagation worked
  });
});
