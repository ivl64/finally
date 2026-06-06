import { test, expect } from '@playwright/test';
import { readCash, trade } from './helpers';

test.describe('Trading', () => {
  test('buy then sell 1 AAPL', async ({ page }) => {
    await page.goto('/');

    const cashBefore = await readCash(page);

    // Buy 1 AAPL.
    await trade(page, 'AAPL', '1', 'buy');

    // Cash decreases.
    await expect.poll(async () => readCash(page), { timeout: 10_000 })
      .toBeLessThan(cashBefore);

    // Position appears in the positions table.
    await expect(page.getByTestId('positions-table').getByText('AAPL', { exact: true }).first())
      .toBeVisible({ timeout: 10_000 });

    const cashAfterBuy = await readCash(page);

    // Sell 1 AAPL.
    await trade(page, 'AAPL', '1', 'sell');

    // Cash increases back toward the original.
    await expect.poll(async () => readCash(page), { timeout: 10_000 })
      .toBeGreaterThan(cashAfterBuy);
  });
});
