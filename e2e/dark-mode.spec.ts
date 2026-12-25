import type { Page } from '@playwright/test';
import { expect, getJson, test } from './fixtures';

const LIGHT_PAGE = 'rgb(240, 244, 245)';
const DARK_PAGE = 'rgb(4, 35, 46)';
const DARK_PANEL = 'rgb(6, 23, 30)';

const SECTIONS = [
  ['/', 'Dashboard'],
  ['/pipeline', 'Pipeline'],
  ['/deals', 'Deals'],
  ['/contacts', 'Contacts'],
  ['/organizations', 'Organizations'],
  ['/deals/1', null],
  ['/contacts/1', null],
  ['/organizations/1', null],
] as const;

const toggle = (page: Page) => page.getByRole('button', { name: 'Dark mode' });
const html = (page: Page) => page.locator('html');

test('starts in light, the default', async ({ page }) => {
  await page.goto('/');
  await expect(html(page)).toHaveAttribute('data-theme', 'light');
  await expect(page.locator('body')).toHaveCSS('background-color', LIGHT_PAGE);
  await expect(toggle(page)).toHaveAttribute('aria-pressed', 'false');
});

test('the toggle is at the top right of every page, the pipeline band included', async ({ page }) => {
  for (const [path, heading] of SECTIONS) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1, name: heading ?? undefined })).toBeVisible();
    const inHeader = page.locator('header.page-head, section.band').getByRole('button', { name: 'Dark mode' });
    await expect(inHeader, `${path} has one toggle in its header`).toHaveCount(1);
    const box = (await inHeader.boundingBox())!;
    expect(box.y, `${path}: near the top`).toBeLessThan(140);
    expect(box.x + box.width, `${path}: at the right edge`).toBeGreaterThan(1440 - 80);
  }
});

test('switches the whole app to dark', async ({ page }) => {
  await page.goto('/');
  await toggle(page).click();

  await expect(html(page)).toHaveAttribute('data-theme', 'dark');
  await expect(toggle(page)).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('body')).toHaveCSS('background-color', DARK_PAGE);
  await expect(page.locator('.panel').first()).toHaveCSS('background-color', DARK_PANEL);
});

test('dark is kept after a reload, from the backend and not only the browser copy', async ({ page, request }) => {
  await page.goto('/');
  await toggle(page).click();
  await expect.poll(async () => (await getJson<{ theme: string }>(request, '/api/settings')).theme).toBe('dark');

  await page.evaluate(() => localStorage.clear());
  await page.reload();

  await expect(html(page)).toHaveAttribute('data-theme', 'dark');
  await expect(page.locator('body')).toHaveCSS('background-color', DARK_PAGE);
});

test('another browser opens in the same mode', async ({ page, browser }) => {
  await page.goto('/');
  await toggle(page).click();
  await expect(html(page)).toHaveAttribute('data-theme', 'dark');
  await expect.poll(() => page.evaluate(() => localStorage.getItem('accountable-theme'))).toBe('dark');
  const origin = new URL(page.url()).origin;

  const other = await browser.newContext({ baseURL: origin });
  const otherPage = await other.newPage();
  await otherPage.goto('/pipeline');

  await expect(html(otherPage)).toHaveAttribute('data-theme', 'dark');
  await other.close();
});

test('switching back to light is kept too', async ({ page, request }) => {
  await page.goto('/');
  await toggle(page).click();
  await expect(html(page)).toHaveAttribute('data-theme', 'dark');
  await toggle(page).click();
  await expect(html(page)).toHaveAttribute('data-theme', 'light');
  await expect.poll(async () => (await getJson<{ theme: string }>(request, '/api/settings')).theme).toBe('light');

  await page.evaluate(() => localStorage.clear());
  await page.reload();

  await expect(html(page)).toHaveAttribute('data-theme', 'light');
  await expect(page.locator('body')).toHaveCSS('background-color', LIGHT_PAGE);
});

test('works from the keyboard', async ({ page }) => {
  await page.goto('/');
  await toggle(page).focus();

  await page.keyboard.press('Enter');
  await expect(html(page)).toHaveAttribute('data-theme', 'dark');
  await page.keyboard.press('Space');
  await expect(html(page)).toHaveAttribute('data-theme', 'light');
});

test('every section, a dialog and a menu work in dark, with no console errors', async ({ page }) => {
  await page.goto('/');
  await toggle(page).click();
  await expect(html(page)).toHaveAttribute('data-theme', 'dark');

  for (const [path, heading] of SECTIONS) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1, name: heading ?? undefined })).toBeVisible();
    await expect(html(page)).toHaveAttribute('data-theme', 'dark');
    await page.waitForLoadState('networkidle');
  }

  await page.goto('/deals');
  await page.getByRole('button', { name: 'New deal' }).click();
  await expect(page.getByRole('dialog', { name: 'New deal' })).toHaveCSS('background-color', DARK_PANEL);
  await page.keyboard.press('Escape');

  await page.goto('/pipeline');
  await page.locator('.card .icon-btn').first().click();
  await expect(page.getByRole('menu')).toBeVisible();
});
