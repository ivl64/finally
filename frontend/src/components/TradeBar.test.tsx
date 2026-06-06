import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api } from '@/lib/api';

vi.mock('@/lib/api', () => ({ api: { trade: vi.fn() } }));

import TradeBar from './TradeBar';

const tradeMock = vi.mocked(api.trade);

afterEach(() => vi.clearAllMocks());

describe('TradeBar', () => {
  it('renders ticker/quantity inputs and buy/sell buttons', () => {
    render(<TradeBar onTraded={vi.fn()} />);
    expect(screen.getByTestId('trade-ticker')).toBeInTheDocument();
    expect(screen.getByTestId('trade-quantity')).toBeInTheDocument();
    expect(screen.getByTestId('buy-button')).toBeInTheDocument();
    expect(screen.getByTestId('sell-button')).toBeInTheDocument();
  });

  it('submits a buy and notifies the parent', async () => {
    const user = userEvent.setup();
    const onTraded = vi.fn();
    tradeMock.mockResolvedValueOnce({} as never);
    render(<TradeBar onTraded={onTraded} />);

    await user.type(screen.getByTestId('trade-ticker'), 'aapl');
    await user.type(screen.getByTestId('trade-quantity'), '5');
    await user.click(screen.getByTestId('buy-button'));

    expect(tradeMock).toHaveBeenCalledWith({ ticker: 'AAPL', quantity: 5, side: 'buy' });
    expect(onTraded).toHaveBeenCalled();
  });

  it('shows a validation error for missing ticker or quantity', async () => {
    const user = userEvent.setup();
    render(<TradeBar onTraded={vi.fn()} />);
    await user.click(screen.getByTestId('buy-button'));
    expect(screen.getByText(/positive quantity/i)).toBeInTheDocument();
    expect(tradeMock).not.toHaveBeenCalled();
  });
});
