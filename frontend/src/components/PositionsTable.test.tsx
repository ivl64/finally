import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { LivePosition } from '@/lib/portfolio';
import PositionsTable from './PositionsTable';

const position: LivePosition = {
  ticker: 'AAPL',
  quantity: 10,
  avg_cost: 100,
  current_price: 110,
  market_value: 1100,
  unrealized_pnl: 100,
  pnl_percent: 10,
  weight: 1,
};

describe('PositionsTable', () => {
  it('shows an empty state with no positions', () => {
    render(<PositionsTable positions={[]} />);
    expect(screen.getByText(/no open positions/i)).toBeInTheDocument();
  });

  it('renders position values formatted', () => {
    render(<PositionsTable positions={[position]} />);
    expect(screen.getByText('AAPL')).toBeInTheDocument();
    expect(screen.getByText('$110.00')).toBeInTheDocument(); // current price
    expect(screen.getByText('$1,100.00')).toBeInTheDocument(); // market value
    expect(screen.getByText('+10.00%')).toBeInTheDocument();
    // avg cost and unrealized P&L both format to $100.00
    expect(screen.getAllByText('$100.00')).toHaveLength(2);
  });
});
