import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { LivePosition } from '@/lib/portfolio';
import Heatmap from './Heatmap';

function position(over: Partial<LivePosition>): LivePosition {
  return {
    ticker: 'AAPL',
    quantity: 10,
    avg_cost: 100,
    current_price: 110,
    market_value: 1100,
    unrealized_pnl: 100,
    pnl_percent: 10,
    weight: 0.5,
    ...over,
  };
}

describe('Heatmap', () => {
  it('renders an empty state when there are no weighted positions', () => {
    render(<Heatmap positions={[]} />);
    expect(screen.getByTestId('portfolio-heatmap')).toHaveTextContent(/no positions/i);
  });

  it('renders a tile per position with ticker and P&L %', () => {
    render(
      <Heatmap
        positions={[
          position({ ticker: 'AAPL', pnl_percent: 10, weight: 0.6 }),
          position({ ticker: 'TSLA', pnl_percent: -4, weight: 0.4 }),
        ]}
      />,
    );
    expect(screen.getByText('AAPL')).toBeInTheDocument();
    expect(screen.getByText('TSLA')).toBeInTheDocument();
    expect(screen.getByText('+10.00%')).toBeInTheDocument();
    expect(screen.getByText('-4.00%')).toBeInTheDocument();
  });

  it('calls onSelect with the ticker when a tile is clicked', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    render(<Heatmap positions={[position({ ticker: 'NVDA' })]} onSelect={onSelect} />);
    await user.click(screen.getByText('NVDA'));
    expect(onSelect).toHaveBeenCalledWith('NVDA');
  });
});
