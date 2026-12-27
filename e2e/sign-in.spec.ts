import type { Page } from '@playwright/test';
import { API, expect, getJson, SESSION_STORAGE_KEY, TEST_ACCOUNT, TEST_PERSON, test } from './fixtures';

const signInHeading = (page: Page) => page.getByRole('heading', { level: 1, name: 'Sign in' });
const heading = (page: Page, name: string) => page.getByRole('heading', { level: 1, name });

async function submit(page: Page, email: string, password: string) {
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
}

const storedSession = (page: Page) =>
  page.evaluate((key) => localStorage.getItem(key), SESSION_STORAGE_KEY);

test.describe('signed out', () => {
  test.use({ signedIn: false });

  for (const path of ['/', '/pipeline', '/deals/1']) {
    test(`${path} shows the sign-in screen, in place of the page`, async ({ page }) => {
      await page.goto(path);
      await expect(signInHeading(page)).toBeVisible();
      await expect(page.getByLabel('Email')).toBeVisible();
      await expect(page.getByLabel('Password')).toBeVisible();
      await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
      await expect(page.getByRole('navigation')).toHaveCount(0);
      await expect(page).toHaveURL((url) => url.pathname === path);
    });
  }

  test('a wrong email or password gets one message that does not say which was wrong', async ({
    page,
    consoleErrors,
  }) => {
    const message = page.getByText("That email and password don't match.");
    await page.goto('/');

    await submit(page, TEST_ACCOUNT.email, 'not-the-password');
    await expect(message).toBeVisible();
    await expect(signInHeading(page)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Sign in' })).toBeEnabled();

    await page.reload();
    await submit(page, 'someone@accountable.test', TEST_ACCOUNT.password);
    await expect(message).toBeVisible();
    expect(await storedSession(page)).toBeNull();

    // Chrome logs the 401 behind the message, the one console error this screen allows.
    expect(consoleErrors.every((error) => error.includes('401'))).toBe(true);
    consoleErrors.length = 0;
  });

  test('the right password lands on the page that was asked for', async ({ page }) => {
    await page.goto('/pipeline');
    await submit(page, TEST_ACCOUNT.email, TEST_ACCOUNT.password);

    await expect(heading(page, 'Pipeline')).toBeVisible();
    await expect(page).toHaveURL(/\/pipeline$/);
    await expect(signInHeading(page)).toHaveCount(0);
  });

  test('a refresh and a new tab keep the person signed in', async ({ page }) => {
    await page.goto('/contacts');
    await submit(page, TEST_ACCOUNT.email, TEST_ACCOUNT.password);
    await expect(heading(page, 'Contacts')).toBeVisible();

    await page.reload();
    await expect(heading(page, 'Contacts')).toBeVisible();
    await expect(signInHeading(page)).toHaveCount(0);

    const tab = await page.context().newPage();
    await tab.goto('/organizations');
    await expect(heading(tab, 'Organizations')).toBeVisible();
  });
});

test('signing out returns to the sign-in screen at the same address, and signing in again comes back', async ({
  page,
}) => {
  await page.goto('/pipeline');
  await expect(heading(page, 'Pipeline')).toBeVisible();
  await page.getByRole('button', { name: 'User menu' }).click();
  await page.getByRole('menuitem', { name: 'Sign out' }).click();

  await expect(signInHeading(page)).toBeVisible();
  await expect(page).toHaveURL(/\/pipeline$/);
  await expect(page.getByRole('navigation')).toHaveCount(0);
  await expect(page.locator('.top-bar')).toHaveCount(0);
  expect(await storedSession(page)).toBeNull();

  await page.reload();
  await expect(signInHeading(page)).toBeVisible();
  await submit(page, TEST_ACCOUNT.email, TEST_ACCOUNT.password);
  await expect(heading(page, 'Pipeline')).toBeVisible();
});

test('the API answers 401 without a token, and keeps only health and config open', async ({
  anonymous,
  request,
}) => {
  const routes = ['/api/me', '/api/settings', '/api/organizations', '/api/contacts', '/api/deals', '/api/pipeline', '/api/dashboard'];
  for (const route of routes) {
    const response = await anonymous.get(`${API}${route}`);
    expect(response.status(), route).toBe(401);
    expect(await response.json(), route).toEqual({ detail: 'Sign in to continue.' });
  }

  const before = await getJson<unknown[]>(request, '/api/organizations');
  const write = await anonymous.post(`${API}/api/organizations`, { data: { name: 'Sneaky Ltd' } });
  expect(write.status()).toBe(401);
  expect(await getJson<unknown[]>(request, '/api/organizations')).toHaveLength(before.length);

  const forged = await anonymous.get(`${API}/api/organizations`, {
    headers: { Authorization: 'Bearer not-a-token' },
  });
  expect(forged.status()).toBe(401);

  expect((await anonymous.get(`${API}/api/health`)).ok()).toBeTruthy();
  const config = await anonymous.get(`${API}/api/config`);
  expect(await config.json()).toEqual({ mode: 'test', supabase_url: null, publishable_key: null });
});

test('the API knows the signed-in person from the token alone', async ({ request }) => {
  const me = await getJson<{ email: string; name: string; initials: string }>(request, '/api/me');
  expect(me).toMatchObject({ email: TEST_ACCOUNT.email, name: TEST_PERSON, initials: 'T' });
});
