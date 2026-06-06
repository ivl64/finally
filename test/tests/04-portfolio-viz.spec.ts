import { test, expect } from '@playwright/test';
import { trade } from './helpers';

test.describe('Portfolio visualization', () => {
  test('heatmap renders a position after buying', async ({ page }) => {
    await page.goto('/');

    await trade(page, 'AAPL', '2', 'buy');

    const heatmap = page.getByTestId('portfolio-heatmap');
    await expect(heatmap).toBeVisible({ timeout: 10_000 });

    // Each position renders as a colored cell (button) inside the heatmap.
    const cell = heatmap.locator('button');
    await expect(cell.first()).toBeVisible({ timeout: 10_000 });
    await expect(cell.first()).toContainText('AAPL');
  });

  test('P&L chart renders', async ({ page }) => {
    await page.goto('/');

    const chart = page.getByTestId('pnl-chart');
    await expect(chart).toBeVisible({ timeout: 15_000 });

    // Lightweight Charts renders into a canvas.
    await expect(chart.locator('canvas').first()).toBeVisible({ timeout: 15_000 });
  });
});
