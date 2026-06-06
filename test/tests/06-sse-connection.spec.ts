import { test, expect } from '@playwright/test';

test.describe('SSE connection', () => {
  test('connection status indicator turns green', async ({ page }) => {
    await page.goto('/');

    const indicator = page.getByTestId('connection-status');
    await expect(indicator).toBeVisible({ timeout: 5_000 });
    await expect(indicator).toHaveAttribute('data-status', 'connected', { timeout: 5_000 });
  });
});
