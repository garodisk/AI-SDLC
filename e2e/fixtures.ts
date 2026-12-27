// Shared end-to-end setup: every test starts from the sample data and with the browser signed
// in as the test person (unless it says `test.use({ signedIn: false })`), fails on any browser
// console error, and fails if the page asks for anything off this computer, which is how the
// tests prove they never touch Supabase.
import {
  test as base,
  expect,
  type APIRequestContext,
  type BrowserContext,
  type BrowserContextOptions,
  type Page,
} from '@playwright/test';
import { execFileSync } from 'node:child_process';
import path from 'node:path';

export const TEST_DB = path.join(__dirname, '.data', 'test.db');
export const API = 'http://127.0.0.1:8100';

/** The one account test mode accepts, and the name made from its email. */
export const TEST_ACCOUNT = { email: 'test@accountable.test', password: 'test' };
export const TEST_PERSON = 'Test';

/** Where the app keeps the signed-in session in the browser (frontend/src/lib/session.ts). */
export const SESSION_STORAGE_KEY = 'accountable-session';

interface Session {
  access_token: string;
  expires_at: number;
}

/** Test mode, whatever the shell holds: the empty settings keep Supabase out of the reset command. */
const TEST_MODE_ENV = {
  ACCOUNTABLE_TEST_MODE: '1',
  ACCOUNTABLE_DB: TEST_DB,
  DATABASE_URL: '',
  SUPABASE_URL: '',
  SUPABASE_PUBLISHABLE_KEY: '',
  UV_NO_ENV_FILE: '1',
};

/** Puts the test person's stored colour choice back to Light, which the reset command leaves alone. */
export async function resetTheme(request: APIRequestContext) {
  const response = await request.put(`${API}/api/settings`, { data: { theme: 'light' } });
  expect(response.ok()).toBeTruthy();
}

/** Runs the real reset command against the test database, which test mode names. */
export function resetData() {
  execFileSync('uv', ['run', 'python', '-m', 'backend.app.seed'], {
    cwd: path.join(__dirname, '..'),
    env: { ...process.env, ...TEST_MODE_ENV },
    stdio: 'pipe',
    shell: process.platform === 'win32',
  });
}

/** Signs in the test account through the API, the way the sign-in screen does in test mode. */
async function signInTestAccount(api: APIRequestContext): Promise<Session> {
  const response = await api.post(`${API}/api/test-sign-in`, { data: TEST_ACCOUNT });
  expect(response.ok()).toBeTruthy();
  const { access_token, expires_in } = (await response.json()) as {
    access_token: string;
    expires_in: number;
  };
  return { access_token, expires_at: Math.floor(Date.now() / 1000) + expires_in };
}

/**
 * The browser's storage as it is after signing in: the session under the app's address.
 * It's real stored state, set once when the browser starts, so signing out or clearing
 * storage in a test sticks, as it does for a person.
 */
function signedInStorage(session: Session, baseURL: string): BrowserContextOptions['storageState'] {
  const value = JSON.stringify(session);
  const origin = new URL(baseURL).origin;
  return { cookies: [], origins: [{ origin, localStorage: [{ name: SESSION_STORAGE_KEY, value }] }] };
}

interface TestFixtures {
  /** Every browser console error, and every request off this computer, during the test. */
  consoleErrors: string[];
  /** Requests to the API with no token. `request` sends the test person's. */
  anonymous: APIRequestContext;
  /** Another browser, signed in as the test person: `browser.newContext()` alone has no session. */
  newSignedInContext: (options?: BrowserContextOptions) => Promise<BrowserContext>;
}

export const test = base.extend<TestFixtures & { signedIn: boolean }, { session: Session }>({
  signedIn: [true, { option: true }],
  session: [
    async ({ playwright }, use) => {
      const api = await playwright.request.newContext();
      await use(await signInTestAccount(api));
      await api.dispose();
    },
    { scope: 'worker' },
  ],
  request: async ({ playwright, session }, use) => {
    const api = await playwright.request.newContext({
      extraHTTPHeaders: { Authorization: `Bearer ${session.access_token}` },
    });
    await use(api);
    await api.dispose();
  },
  anonymous: async ({ playwright }, use) => {
    const api = await playwright.request.newContext();
    await use(api);
    await api.dispose();
  },
  storageState: async ({ session, signedIn, baseURL }, use) => {
    await use(signedIn ? signedInStorage(session, baseURL!) : undefined);
  },
  newSignedInContext: async ({ browser, session, baseURL }, use) => {
    const opened: BrowserContext[] = [];
    await use(async (options = {}) => {
      const storageState = signedInStorage(session, options.baseURL ?? baseURL!);
      const context = await browser.newContext({ baseURL, ...options, storageState });
      opened.push(context);
      return context;
    });
    await Promise.all(opened.map((context) => context.close()));
  },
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

/** Gets JSON from the API as the test person, since `request` sends their token. */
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
