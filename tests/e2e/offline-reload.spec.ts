import { expect, test } from '@playwright/test';

test('reloads the production shell while the browser context is offline', async ({
  page,
  context,
}) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Offline foundation ready' })).toBeVisible();

  await page.waitForFunction(async () => {
    if (!('serviceWorker' in navigator)) {
      return false;
    }

    await navigator.serviceWorker.ready;
    return true;
  });
  await page.reload();
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);

  await context.setOffline(true);
  await page.reload();

  await expect(page.getByRole('heading', { name: 'Offline foundation ready' })).toBeVisible();
  await expect(page.getByText(/local persistence, and offline runtime/i)).toBeVisible();
});
