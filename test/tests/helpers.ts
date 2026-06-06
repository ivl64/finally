import { Page, expect } from '@playwright/test';

export const DEFAULT_TICKERS = [
  'AAPL', 'GOOGL', 'MSFT', 'AMZN', 'TSLA',
  'NVDA', 'META', 'JPM', 'V', 'NFLX',
];

/** Wait for the SSE-fed price stream to have populated at least one ticker price. */
export async function waitForPrices(page: Page) {
  const price = page.getByTestId('price-cell').first();
  await expect(price).toBeVisible({ timeout: 15_000 });
  await expect(price).toHaveText(/\d+\.\d{2}/, { timeout: 15_000 });
}

/** Read the cash balance shown in the header as a number, once it has loaded. */
export async function readCash(page: Page): Promise<number> {
  const el = page.getByTestId('cash-balance');
  await expect(el).toHaveText(/\d/, { timeout: 15_000 });
  return parseMoney((await el.textContent()) ?? '');
}

export function parseMoney(text: string): number {
  const m = text.replace(/,/g, '').match(/-?\$?\s*(-?\d+(\.\d+)?)/);
  return m ? parseFloat(m[1]) : NaN;
}

/** Execute a trade through the trade bar. */
export async function trade(page: Page, ticker: string, qty: string, side: 'buy' | 'sell') {
  await page.getByTestId('trade-ticker').fill(ticker);
  await page.getByTestId('trade-quantity').fill(qty);
  await page.getByTestId(side === 'buy' ? 'buy-button' : 'sell-button').click();
}
