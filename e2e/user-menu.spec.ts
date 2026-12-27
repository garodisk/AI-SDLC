import type { APIRequestContext, Page } from '@playwright/test';
import { expect, getJson, TEST_ACCOUNT, TEST_PERSON, test } from './fixtures';

const LIGHT_PAGE = 'rgb(240, 244, 245)';
const DARK_PAGE = 'rgb(4, 35, 46)';
const DARK_PANEL = 'rgb(6, 23, 30)';

/** Where the app keeps the last theme choice in the browser, for the first paint. */
const THEME_CACHE_KEY = 'accountable-theme';
const SESSION_STORAGE_KEY = 'accountable-session';

const CHOICES = ['Light', 'Dark', 'System'] as const;
type Choice = (typeof CHOICES)[number];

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

const TOP_BAR_SPACE = 64; // the top bar (40px) and the space under it (24px) sit above every header

const html = (page: Page) => page.locator('html');
// While the menu is open, the rest of the page is hidden from assistive technology, so the
// button is found with `includeHidden`: it's the same locator open or closed.
const userButton = (page: Page) => page.getByRole('button', { name: 'User menu', includeHidden: true });
const userMenu = (page: Page) => page.getByRole('menu', { name: 'User menu' });
const choiceItem = (page: Page, choice: Choice) => userMenu(page).getByRole('menuitemradio', { name: choice });
const signInHeading = (page: Page) => page.getByRole('heading', { level: 1, name: 'Sign in' });

const expectMode = (page: Page, mode: 'light' | 'dark') =>
  expect(html(page)).toHaveAttribute('data-theme', mode);

async function openMenu(page: Page) {
  await userButton(page).click();
  await expect(userMenu(page)).toBeVisible();
}

async function choose(page: Page, choice: Choice) {
  await openMenu(page);
  await choiceItem(page, choice).click();
  await expect(userMenu(page)).toBeHidden();
}

/** Opens the menu and checks that exactly this choice has the check, then closes it again. */
async function expectChecked(page: Page, checked: Choice) {
  await openMenu(page);
  for (const choice of CHOICES) {
    await expect(choiceItem(page, choice)).toHaveAttribute('aria-checked', String(choice === checked));
  }
  await page.keyboard.press('Escape');
  await expect(userMenu(page)).toBeHidden();
}

/** What the backend holds as this person's choice. */
const storedChoice = async (request: APIRequestContext) =>
  (await getJson<{ theme: string }>(request, '/api/settings')).theme;

/** Chooses, then waits for the backend to hold it, so going to another page can't cut the save short. */
async function chooseAndSave(page: Page, request: APIRequestContext, choice: Choice) {
  await choose(page, choice);
  await expect.poll(() => storedChoice(request)).toBe(choice.toLowerCase());
}

/** After the device's setting changes, gives the page the chance to have heard about it. */
async function afterDeviceChange(page: Page, colorScheme: 'light' | 'dark') {
  await page.emulateMedia({ colorScheme });
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
}

test('starts in light, the default, with a check on Light', async ({ page }) => {
  await page.goto('/');
  await expectMode(page, 'light');
  await expect(page.locator('body')).toHaveCSS('background-color', LIGHT_PAGE);
  await expectChecked(page, 'Light');
});

test('the menu opens with the name and email, the three theme choices and Sign out', async ({ page }) => {
  await page.goto('/');
  await expect(userButton(page)).toHaveText('T');
  await openMenu(page);

  const menu = userMenu(page);
  await expect(menu).toContainText(TEST_PERSON);
  await expect(menu).toContainText(TEST_ACCOUNT.email);
  await expect(menu.getByRole('group', { name: 'Theme' }).getByRole('menuitemradio')).toHaveText([...CHOICES]);
  await expect(menu.getByRole('menuitem')).toHaveText(['Sign out']); // the name and email aren't choices
});

test('Light, Dark and System each apply at once, with the check on the one chosen', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');

  await choose(page, 'Dark');
  await expectMode(page, 'dark');
  await expectChecked(page, 'Dark');

  await choose(page, 'Light');
  await expectMode(page, 'light');
  await expectChecked(page, 'Light');

  await page.emulateMedia({ colorScheme: 'dark' });
  await expectMode(page, 'light'); // Light stays light, whatever the device says
  await choose(page, 'System');
  await expectMode(page, 'dark');
  await expectChecked(page, 'System');
});

test('Dark switches the whole app to dark', async ({ page }) => {
  await page.goto('/');
  await choose(page, 'Dark');

  await expectMode(page, 'dark');
  await expect(page.locator('body')).toHaveCSS('background-color', DARK_PAGE);
  await expect(page.locator('.panel').first()).toHaveCSS('background-color', DARK_PANEL);
});

test('System follows the device live, both ways, and stops following once Light or Dark is chosen', async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');
  await choose(page, 'System');
  await expectMode(page, 'light');

  await afterDeviceChange(page, 'dark');
  await expectMode(page, 'dark');
  await afterDeviceChange(page, 'light');
  await expectMode(page, 'light');

  await afterDeviceChange(page, 'dark');
  await expectMode(page, 'dark');
  await choose(page, 'Light');
  await afterDeviceChange(page, 'light');
  await afterDeviceChange(page, 'dark');
  await expectMode(page, 'light');

  await choose(page, 'Dark');
  await afterDeviceChange(page, 'light');
  await expectMode(page, 'dark');
});

test('Dark is kept after a reload, from the backend for this person and not only the browser copy', async ({
  page,
  request,
  newSignedInContext,
}) => {
  await page.goto('/');
  await chooseAndSave(page, request, 'Dark');
  await expect
    .poll(() => page.evaluate((key) => localStorage.getItem(key), THEME_CACHE_KEY))
    .toBe('dark'); // the browser keeps the last choice for the first paint

  await page.reload();
  await expectMode(page, 'dark');
  await expect(page.locator('body')).toHaveCSS('background-color', DARK_PAGE);

  await page.evaluate((key) => localStorage.removeItem(key), THEME_CACHE_KEY);
  await page.reload();
  await expectMode(page, 'dark');
  await expect(page.locator('body')).toHaveCSS('background-color', DARK_PAGE);
  await expectChecked(page, 'Dark');

  // Another browser, signed in as the same person, has no copy of its own to go by.
  const other = await newSignedInContext({ baseURL: new URL(page.url()).origin });
  const otherPage = await other.newPage();
  await otherPage.goto('/pipeline');
  await expectMode(otherPage, 'dark');
  await expectChecked(otherPage, 'Dark');
});

test('switching back to Light is kept too', async ({ page, request }) => {
  await page.goto('/');
  await chooseAndSave(page, request, 'Dark');
  await expectMode(page, 'dark');
  await chooseAndSave(page, request, 'Light');
  await expectMode(page, 'light');

  await page.evaluate((key) => localStorage.removeItem(key), THEME_CACHE_KEY);
  await page.reload();
  await expectMode(page, 'light');
  await expect(page.locator('body')).toHaveCSS('background-color', LIGHT_PAGE);
  await expectChecked(page, 'Light');
});

test('System is kept too, and the device decides after a reload', async ({ page, request }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');
  await chooseAndSave(page, request, 'System');

  await page.evaluate((key) => localStorage.removeItem(key), THEME_CACHE_KEY);
  await afterDeviceChange(page, 'dark');
  await page.reload();
  await expectMode(page, 'dark');
  await expectChecked(page, 'System');
});

test('a failed save goes back to the choice it had, and says so', async ({ page, request, consoleErrors }) => {
  await page.route('**/api/settings', (route) =>
    route.request().method() === 'PUT'
      ? route.fulfill({ status: 500, json: { detail: 'The database is unavailable.' } })
      : route.fallback(),
  );
  await page.goto('/');
  await expectChecked(page, 'Light'); // the backend's answer has come

  await choose(page, 'Dark');

  await expect(page.getByText("Couldn't save your choice: The database is unavailable.", { exact: true })).toBeVisible();
  await expectMode(page, 'light');
  await expectChecked(page, 'Light');
  expect(await storedChoice(request)).toBe('light');

  // Chrome logs the 500 behind the message, the one console error this test allows.
  expect(consoleErrors.every((error) => error.includes('500'))).toBe(true);
  consoleErrors.length = 0;
});

test('the top bar and the user menu are on every page, and no header has a theme toggle', async ({ page }) => {
  for (const [path, heading] of SECTIONS) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1, name: heading ?? undefined })).toBeVisible();
    await expect(page.locator('.top-bar'), `${path} has the top bar`).toBeVisible();
    await expect(page.getByRole('combobox', { name: 'Search all records' })).toBeVisible();

    const button = userButton(page);
    await expect(button, `${path} has the user menu`).toBeVisible();
    const box = (await button.boundingBox())!;
    expect(box.y, `${path}: at the top`).toBeLessThan(TOP_BAR_SPACE);
    expect(box.x + box.width, `${path}: at the right edge`).toBeGreaterThan(1440 - 80);

    const header = page.locator('header.page-head, section.band');
    await expect(header, `${path} has a header`).toHaveCount(1);
    await expect(header.getByRole('button', { name: /mode|theme/i }), `${path} has no toggle`).toHaveCount(0);
  }
});

test('the top bar and the user menu are there while a record loads, and when a page or record is missing', async ({
  page,
  consoleErrors,
}) => {
  let release!: () => void;
  const answerHeld = new Promise<void>((resolve) => (release = resolve));
  await page.route('**/api/deals/1', async (route) => {
    await answerHeld;
    await route.fallback();
  });
  await page.goto('/deals/1');
  await expect(page.locator('.top-bar')).toBeVisible();
  await expect(userButton(page)).toBeVisible();
  await expect(page.getByRole('region', { name: 'Details' })).toHaveCount(0); // still loading
  release();
  await expect(page.getByRole('region', { name: 'Details' })).toBeVisible();

  await page.goto('/invoices');
  await expect(page.getByText("That page doesn't exist.")).toBeVisible();
  await expect(userButton(page)).toBeVisible();
  for (const path of ['/deals/99999', '/contacts/99999', '/organizations/99999']) {
    await page.goto(path);
    await expect(page.getByRole('alert')).toContainText("doesn't exist");
    await expect(page.locator('.top-bar'), `${path} has the top bar`).toBeVisible();
    await expect(userButton(page), `${path} has the user menu`).toBeVisible();
  }
  await choose(page, 'Dark');
  await expectMode(page, 'dark');

  // Chrome logs the 404 behind "doesn't exist", the one console error the spec allows.
  expect(consoleErrors.every((error) => error.includes('404'))).toBe(true);
  consoleErrors.length = 0;
});

test('works from the keyboard: open, move, choose, Escape, and focus comes back to the button', async ({ page }) => {
  await page.goto('/');
  const button = userButton(page);
  await expect(button).toHaveText('T');
  await button.focus();

  await page.keyboard.press('Enter');
  await expect(userMenu(page)).toBeVisible();
  await expect(choiceItem(page, 'Light')).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(choiceItem(page, 'Dark')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(userMenu(page)).toBeHidden();
  await expectMode(page, 'dark');
  await expect(button).toBeFocused();

  await page.keyboard.press('Space');
  await expect(userMenu(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(userMenu(page)).toBeHidden();
  await expect(button).toBeFocused();
  await expectMode(page, 'dark');

  await page.keyboard.press('ArrowDown');
  await expect(userMenu(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(button).toBeFocused();
});

test('Sign out, reached by keyboard, ends the session, and a reload stays on the sign-in screen', async ({ page }) => {
  await page.goto('/contacts');
  const button = userButton(page);
  await expect(button).toHaveText('T');
  await button.focus();
  await page.keyboard.press('Enter');
  await expect(choiceItem(page, 'Light')).toBeFocused();
  for (const next of ['Dark', 'System'] as const) {
    await page.keyboard.press('ArrowDown');
    await expect(choiceItem(page, next)).toBeFocused();
  }
  await page.keyboard.press('ArrowDown');
  await expect(userMenu(page).getByRole('menuitem', { name: 'Sign out' })).toBeFocused();
  await page.keyboard.press('Enter');

  await expect(signInHeading(page)).toBeVisible();
  await expect(page).toHaveURL((url) => url.pathname === '/contacts');
  await page.reload();
  await expect(signInHeading(page)).toBeVisible();
  expect(await page.evaluate((key) => localStorage.getItem(key), SESSION_STORAGE_KEY)).toBeNull();
});

test('every section, a dialog and a menu work in dark, with no console errors', async ({ page, request }) => {
  await page.goto('/');
  await chooseAndSave(page, request, 'Dark');
  await expectMode(page, 'dark');

  for (const [path, heading] of SECTIONS) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1, name: heading ?? undefined })).toBeVisible();
    await expectMode(page, 'dark');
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
