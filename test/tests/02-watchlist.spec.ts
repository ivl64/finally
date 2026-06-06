import { test, expect } from '@playwright/test';

test.describe('Watchlist management', () => {
  test('add a new ticker', async ({ page }) => {
    await page.goto('/');

    await page.getByTestId('add-ticker-input').fill('PYPL');
    await page.getByTestId('add-ticker-button').click();

    await expect(page.getByText('PYPL', { exact: true }).first()).toBeVisible({ timeout: 10_000 });
  });

  test('remove an existing ticker', async ({ page }) => {
    await page.goto('/');

    await expect(page.getByTestId('remove-ticker-NFLX')).toBeVisible({ timeout: 15_000 });

    await page.getByTestId('remove-ticker-NFLX').click();

    await expect(page.getByTestId('remove-ticker-NFLX')).toHaveCount(0, { timeout: 10_000 });
  });
});
