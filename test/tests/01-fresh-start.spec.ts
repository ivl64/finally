import { test, expect } from '@playwright/test';
import { DEFAULT_TICKERS, waitForPrices, readCash } from './helpers';

test.describe('Fresh start', () => {
  test('default watchlist, ~$10k cash, prices streaming', async ({ page }) => {
    await page.goto('/');

    // All 10 default tickers present in the watchlist (each row has a remove control).
    for (const ticker of DEFAULT_TICKERS) {
      await expect(page.getByTestId(`remove-ticker-${ticker}`)).toBeVisible({ timeout: 15_000 });
    }

    // Cash balance around $10,000.
    const cash = await readCash(page);
    expect(cash).toBeGreaterThan(9000);
    expect(cash).toBeLessThanOrEqual(10000);

    // At least one live price visible and streaming.
    await waitForPrices(page);
  });
});
