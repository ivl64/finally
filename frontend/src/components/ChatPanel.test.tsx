import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api } from '@/lib/api';

vi.mock('@/lib/api', () => ({ api: { chat: vi.fn() } }));

import ChatPanel from './ChatPanel';

const chatMock = vi.mocked(api.chat);

afterEach(() => vi.clearAllMocks());

function setup() {
  const onActions = vi.fn();
  render(<ChatPanel collapsed={false} onToggle={vi.fn()} onActions={onActions} />);
  return { onActions };
}

describe('ChatPanel', () => {
  it('shows the empty prompt initially', () => {
    setup();
    expect(screen.getByText(/ask about your portfolio/i)).toBeInTheDocument();
  });

  it('renders the user message and the assistant response with a trade card', async () => {
    chatMock.mockResolvedValue({
      message: 'Bought it.',
      trades_executed: [
        {
          ticker: 'AAPL',
          side: 'buy',
          quantity: 1,
          price: 190,
          cost: 190,
          cash_balance: 9810,
          executed_at: '',
        },
      ],
      watchlist_changes: [],
      errors: [],
    });

    const { onActions } = setup();
    await userEvent.type(screen.getByTestId('chat-input'), 'buy AAPL');
    await userEvent.click(screen.getByTestId('chat-send'));

    expect(screen.getByText('buy AAPL')).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByTestId('chat-message-assistant')).toHaveTextContent('Bought it.'),
    );
    expect(screen.getByText(/BUY/)).toBeInTheDocument();
    expect(screen.getByText('1 AAPL')).toBeInTheDocument();
    expect(onActions).toHaveBeenCalled(); // refresh after a trade
  });

  it('shows a loading indicator while the request is in flight', async () => {
    let resolve!: (v: never) => void;
    chatMock.mockReturnValue(new Promise((r) => (resolve = r as never)));

    setup();
    await userEvent.type(screen.getByTestId('chat-input'), 'hello');
    await userEvent.click(screen.getByTestId('chat-send'));

    // Send button is disabled while busy → proxy for the loading state.
    expect(screen.getByTestId('chat-send')).toBeDisabled();
    resolve({ message: 'hi', trades_executed: [], watchlist_changes: [], errors: [] } as never);
    await waitFor(() => expect(screen.getByTestId('chat-send')).not.toBeDisabled());
  });
});
