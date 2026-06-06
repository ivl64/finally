import { test, expect } from '@playwright/test';

test.describe('AI chat (LLM_MOCK)', () => {
  test('send a message and receive a response', async ({ page }) => {
    await page.goto('/');

    await page.getByTestId('chat-input').fill('How does my portfolio look?');
    await page.getByTestId('chat-send').click();

    // An assistant response appears (mock is fast).
    await expect(page.getByTestId('chat-message-assistant').first())
      .toBeVisible({ timeout: 15_000 });

    // No visible error state.
    await expect(page.getByText(/something went wrong|request failed/i)).toHaveCount(0);
  });
});
