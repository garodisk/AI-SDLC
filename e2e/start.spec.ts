import { expect, test } from './fixtures';

test('opens on the dashboard with sample data on every screen', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Revenue won this month' })).toContainText('$');
  await expect(page.getByRole('heading', { name: 'Revenue won' })).toBeVisible();
  await expect(page.getByRole('list', { name: 'Recent activity' }).getByRole('listitem')).toHaveCount(10);

  await page.getByRole('link', { name: 'Pipeline' }).click();
  await expect(page.locator('.card').first()).toBeVisible();
  for (const [link, minimum] of [['Deals', 10], ['Contacts', 50], ['Organizations', 18]] as const) {
    await page.getByRole('navigation').getByRole('link', { name: link }).click();
    await expect(page.getByRole('heading', { level: 1, name: link })).toBeVisible();
    await expect.poll(() => page.locator('table.data tbody tr').count()).toBeGreaterThanOrEqual(minimum);
  }
});

test('every page has its own address that survives a refresh, and Back works', async ({ page }) => {
  await page.goto('/contacts');
  await page.locator('table.data tbody tr').first().click();
  await expect(page).toHaveURL(/\/contacts\/\d+$/);
  await expect(page.getByRole('heading', { level: 1 })).not.toHaveText('Contacts');
  const name = await page.getByRole('heading', { level: 1 }).innerText();
  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(name);
  await page.goBack();
  await expect(page).toHaveURL(/\/contacts$/);
});
