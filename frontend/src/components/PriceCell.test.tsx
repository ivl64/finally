import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import PriceCell from './PriceCell';

describe('PriceCell', () => {
  it('renders -- when price is null', () => {
    render(<PriceCell price={null} />);
    expect(screen.getByTestId('price-cell')).toHaveTextContent('--');
  });

  it('formats the price to 2 decimals', () => {
    render(<PriceCell price={190.5} />);
    expect(screen.getByTestId('price-cell')).toHaveTextContent('190.50');
  });

  it('flashes green on an uptick', () => {
    const { rerender } = render(<PriceCell price={100} />);
    rerender(<PriceCell price={101} />);
    expect(screen.getByTestId('price-cell')).toHaveClass('flash-up');
  });

  it('flashes red on a downtick', () => {
    const { rerender } = render(<PriceCell price={100} />);
    rerender(<PriceCell price={99} />);
    expect(screen.getByTestId('price-cell')).toHaveClass('flash-down');
  });

  it('does not flash when the price is unchanged', () => {
    const { rerender } = render(<PriceCell price={100} />);
    rerender(<PriceCell price={100} />);
    const cell = screen.getByTestId('price-cell');
    expect(cell).not.toHaveClass('flash-up');
    expect(cell).not.toHaveClass('flash-down');
  });
});
