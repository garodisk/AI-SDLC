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
