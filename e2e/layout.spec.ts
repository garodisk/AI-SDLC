import { expect, test } from './fixtures';

const PAGES = ['/', '/pipeline', '/deals', '/contacts', '/organizations', '/deals/1', '/contacts/1', '/organizations/1'];

for (const width of [1280, 1440]) {
  test(`nothing scrolls sideways at ${width}px, and all six columns show`, async ({ page }) => {
    await page.setViewportSize({ width, height: 860 });
    for (const path of PAGES) {
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await page.waitForLoadState('networkidle');
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow, `${path} scrolls sideways`).toBeLessThanOrEqual(0);
    }
    await page.goto('/pipeline');
    const columns = page.locator('section.col');
    await expect(columns).toHaveCount(6);
    for (let i = 0; i < 6; i++) {
      const box = (await columns.nth(i).boundingBox())!;
      expect(box.x + box.width).toBeLessThanOrEqual(width);
      expect(box.width).toBeGreaterThan(150);
    }
    const sidebar = (await page.locator('aside.side').boundingBox())!;
    expect(sidebar.width).toBe(width < 1440 ? 72 : 232);
  });
}

// Pages that don't exist and records that don't exist keep the top bar too.
const MISSING = ['/invoices', '/deals/99999', '/contacts/99999', '/organizations/99999'];

for (const width of [1280, 1440]) {
  test(`the top bar fits at ${width}px on every page, and the results open inside the window`, async ({
    page,
    consoleErrors,
  }) => {
    await page.setViewportSize({ width, height: 860 });
    const topBar = page.locator('.top-bar');
    const searchBox = page.getByRole('combobox', { name: 'Search all records' });
    const noSidewaysScroll = () =>
      page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

    for (const path of [...PAGES, ...MISSING]) {
      await page.goto(path);
      await expect(topBar, `${path} has the top bar`).toBeVisible();
      await expect(searchBox).toBeVisible();
      await page.waitForLoadState('networkidle');

      const sidebar = (await page.locator('aside.side').boundingBox())!;
      const bar = (await topBar.boundingBox())!;
      expect(bar.height, `${path}: 40px tall`).toBe(40);
      expect(bar.y, `${path}: at the top of the main area`).toBeLessThan(64);
      expect(bar.x, `${path}: beside the sidebar, not under it`).toBeGreaterThanOrEqual(sidebar.x + sidebar.width);
      expect(bar.x + bar.width, `${path}: inside the window`).toBeLessThanOrEqual(width);
      const box = (await searchBox.boundingBox())!;
      expect(box.x, `${path}: search box starts inside the bar`).toBeGreaterThanOrEqual(bar.x);
      expect(box.x + box.width, `${path}: search box ends inside the bar`).toBeLessThanOrEqual(bar.x + bar.width);
      expect(await noSidewaysScroll(), `${path} scrolls sideways`).toBeLessThanOrEqual(0);
    }

    await page.goto('/');
    await searchBox.fill('a');
    const results = page.getByRole('listbox', { name: 'Search results' });
    await expect(results).toBeVisible();
    const panel = (await results.boundingBox())!;
    expect(panel.x + panel.width, 'the results end inside the window').toBeLessThanOrEqual(width);
    expect(await noSidewaysScroll(), 'open results scroll sideways').toBeLessThanOrEqual(0);

    // Chrome logs the 404 behind "doesn't exist", the one console error the spec allows.
    expect(consoleErrors.every((error) => error.includes('404'))).toBe(true);
    consoleErrors.length = 0;
  });
}

test('every screen can be reached by keyboard, and focus is visible', async ({ page }) => {
  await page.goto('/');
  for (const section of ['Pipeline', 'Deals', 'Contacts', 'Organizations']) {
    const link = page.getByRole('navigation').getByRole('link', { name: section });
    let found = false;
    for (let i = 0; i < 40 && !found; i++) {
      await page.keyboard.press('Tab');
      found = await link.evaluate((el) => el === document.activeElement);
    }
    expect(found, `${section} link reachable by Tab`).toBe(true);
    const outline = await link.evaluate((el) => getComputedStyle(el).outlineStyle);
    expect(outline).not.toBe('none');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { level: 1, name: section })).toBeVisible();
  }
});

test('dialogs trap focus and return it to the button that opened them', async ({ page }) => {
  await page.goto('/organizations');
  const opener = page.getByRole('button', { name: 'New organization' });
  await opener.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'New organization' });
  await expect(dialog.getByLabel('Name')).toBeFocused();
  for (let i = 0; i < 8; i++) {
    await page.keyboard.press('Tab');
    expect(await dialog.evaluate((el) => el.contains(document.activeElement))).toBe(true);
  }
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(opener).toBeFocused();
});
