// Shared end-to-end setup: every test starts from the sample data, fails on any
// browser console error, and fails if the page asks for anything off this computer.
import { test as base, expect, type APIRequestContext, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import path from 'node:path';

export const TEST_DB = path.join(__dirname, '.data', 'test.db');
export const API = 'http://127.0.0.1:8100';

/** Puts the stored colour mode back to the default, which the reset command leaves alone. */
export async function resetTheme(request: APIRequestContext) {
  const response = await request.put(`${API}/api/settings`, { data: { theme: 'light' } });
  expect(response.ok()).toBeTruthy();
}

/** Runs the real reset command against the test database. */
export function resetData() {
  execFileSync('uv', ['run', 'python', '-m', 'backend.app.seed', '--db', TEST_DB], {
    cwd: path.join(__dirname, '..'),
    stdio: 'pipe',
    shell: process.platform === 'win32',
  });
}

export const test = base.extend<{ consoleErrors: string[] }>({
  consoleErrors: [
    async ({ page, request }, use) => {
      resetData();
      await resetTheme(request);
      const errors: string[] = [];
      page.on('console', (message) => {
        if (message.type() === 'error') errors.push(message.text());
      });
      page.on('pageerror', (error) => errors.push(error.message));
      await page.route(/^https?:\/\/(?!localhost|127\.0\.0\.1)/, (route) => {
        errors.push(`Request off this computer: ${route.request().url()}`);
        return route.abort();
      });
      await use(errors);
      expect(errors, 'browser console errors').toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

export async function getJson<T>(request: APIRequestContext, urlPath: string): Promise<T> {
  const response = await request.get(`${API}${urlPath}`);
  expect(response.ok()).toBeTruthy();
  return (await response.json()) as T;
}

/** Picks an option in one of the searchable dropdowns. */
export async function pick(page: Page, label: string | RegExp, option: string) {
  await page.getByRole('combobox', { name: label }).click();
  await page.getByPlaceholder('Search…').fill(option);
  await page.getByRole('option', { name: option, exact: false }).first().click();
}

/** The data rows of the table on the page. */
export function tableRows(page: Page) {
  return page.locator('table.data tbody tr');
}

export function firstCellTexts(page: Page) {
  return page.locator('table.data tbody tr td:first-child').allInnerTexts();
}

export function today(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export interface Deal {
  id: number;
  name: string;
  stage: string;
  probability: number;
  close_date: string;
  is_late: boolean;
  contact_id: number | null;
  organization_id: number;
  value: number;
}
