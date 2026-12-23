import { expect, test } from './fixtures';

const SCREENS: [string, string][] = [
  ['Pipeline', '.card'],
  ['Deals', 'table.data tbody tr'],
  ['Contacts', 'table.data tbody tr'],
  ['Organizations', 'table.data tbody tr'],
  ['Dashboard', '.recharts-area-curve'],
];

test('every screen shows its data within a second', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.recharts-area-curve')).toBeVisible();
  for (const [link, selector] of SCREENS) {
    const started = Date.now();
    await page.getByRole('navigation').getByRole('link', { name: link }).click();
    await expect(page.locator(selector).first()).toBeVisible({ timeout: 1000 });
    expect(Date.now() - started, `${link} took too long`).toBeLessThan(1000);
  }
});
