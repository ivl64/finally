'use client';

import { useEffect, useRef, useState } from 'react';
import { api } from '@/lib/api';
import { fmtMoney } from '@/lib/format';
import type { ChatMessage } from '@/lib/types';

interface ChatPanelProps {
  collapsed: boolean;
  onToggle: () => void;
  onActions: () => void; // refresh portfolio/watchlist after the AI acts
}

function ActionCards({ msg }: { msg: ChatMessage }) {
  const hasAny =
    (msg.trades?.length ?? 0) > 0 ||
    (msg.watchlistChanges?.length ?? 0) > 0 ||
    (msg.errors?.length ?? 0) > 0;
  if (!hasAny) return null;

  return (
    <div className="mt-1.5 flex flex-col gap-1">
      {msg.trades?.map((t, i) => (
        <div
          key={`t${i}`}
          className="rounded border border-border bg-bg-base px-2 py-1 text-[11px]"
        >
          <span className={t.side === 'buy' ? 'text-accent-blue' : 'text-accent-purple'}>
            {t.side.toUpperCase()}
          </span>{' '}
          <span className="font-semibold text-gray-100">{t.quantity} {t.ticker}</span>{' '}
          <span className="text-gray-400">@ {fmtMoney(t.price)} = {fmtMoney(t.cost)}</span>
        </div>
      ))}
      {msg.watchlistChanges?.map((w, i) => (
        <div
          key={`w${i}`}
          className="rounded border border-border bg-bg-base px-2 py-1 text-[11px] text-gray-300"
        >
          Watchlist {w.action === 'add' ? 'added' : 'removed'}:{' '}
          <span className="font-semibold text-accent-yellow">{w.ticker}</span>
        </div>
      ))}
      {msg.errors?.map((e, i) => (
        <div
          key={`e${i}`}
          className="rounded border border-down/40 bg-down/10 px-2 py-1 text-[11px] text-down"
        >
          {e}
        </div>
      ))}
    </div>
  );
}

export default function ChatPanel({ collapsed, onToggle, onActions }: ChatPanelProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, busy]);

  async function send() {
    const text = input.trim();
    if (!text || busy) return;
    setInput('');
    setMessages((m) => [...m, { role: 'user', content: text }]);
    setBusy(true);
    try {
      const res = await api.chat(text);
      setMessages((m) => [
        ...m,
        {
          role: 'assistant',
          content: res.message,
          trades: res.trades_executed,
          watchlistChanges: res.watchlist_changes,
          errors: res.errors,
        },
      ]);
      if (res.trades_executed.length || res.watchlist_changes.length) onActions();
    } catch {
      setMessages((m) => [
        ...m,
        { role: 'assistant', content: 'Sorry — I could not reach the assistant.', errors: [] },
      ]);
    } finally {
      setBusy(false);
    }
  }

  if (collapsed) {
    return (
      <button
        type="button"
        onClick={onToggle}
        className="flex w-10 shrink-0 flex-col items-center justify-center gap-2 rounded-md border border-border bg-bg-panel text-[11px] uppercase tracking-wider text-gray-400 hover:text-accent-yellow"
      >
        <span className="[writing-mode:vertical-rl]">AI Assistant</span>
      </button>
    );
  }

  return (
    <div className="flex w-80 shrink-0 flex-col overflow-hidden rounded-md border border-border bg-bg-panel">
      <header className="flex items-center justify-between border-b border-border-muted px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-gray-400">
        <span>AI Assistant</span>
        <button type="button" onClick={onToggle} className="text-gray-500 hover:text-gray-200">
          ⟩
        </button>
      </header>

      <div ref={scrollRef} className="flex-1 space-y-3 overflow-auto p-3">
        {messages.length === 0 && (
          <p className="text-xs text-gray-600">
            Ask about your portfolio, request analysis, or tell me to trade.
          </p>
        )}
        {messages.map((m, i) => (
          <div key={i} className={m.role === 'user' ? 'text-right' : 'text-left'}>
            <div
              data-testid={m.role === 'assistant' ? 'chat-message-assistant' : 'chat-message-user'}
              className={`inline-block max-w-[90%] rounded-md px-2.5 py-1.5 text-xs ${
                m.role === 'user'
                  ? 'bg-accent-blue/20 text-gray-100'
                  : 'bg-bg-elevated text-gray-200'
              }`}
            >
              <span className="whitespace-pre-wrap">{m.content}</span>
            </div>
            {m.role === 'assistant' && <ActionCards msg={m} />}
          </div>
        ))}
        {busy && (
          <div className="flex items-center gap-1 text-xs text-gray-500">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent-yellow" />
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent-yellow [animation-delay:150ms]" />
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent-yellow [animation-delay:300ms]" />
          </div>
        )}
      </div>

      <div className="flex items-center gap-2 border-t border-border-muted p-2">
        <input
          data-testid="chat-input"
          aria-label="Chat message"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && send()}
          placeholder="Message FinAlly..."
          className="flex-1 rounded border border-border bg-bg-base px-2 py-1 text-xs text-gray-100 placeholder:text-gray-600 focus:border-accent-blue focus:outline-none"
        />
        <button
          data-testid="chat-send"
          type="button"
          onClick={send}
          disabled={busy}
          className="rounded bg-accent-purple px-3 py-1 text-xs font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
        >
          Send
        </button>
      </div>
    </div>
  );
}
