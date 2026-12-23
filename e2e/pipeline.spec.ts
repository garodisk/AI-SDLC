import type { Locator, Page } from '@playwright/test';
import { expect, getJson, pick, test, today, type Deal } from './fixtures';

const column = (page: Page, stage: string) => page.locator(`section.col[data-stage="${stage}"]`);
const cards = (page: Page, stage: string) => column(page, stage).locator('.card');
const cardNames = (page: Page, stage: string) => cards(page, stage).locator('h3').allInnerTexts();

/** Opens the board and waits for its cards. */
async function openBoard(page: Page) {
  await page.goto('/pipeline');
  await expect(page.locator('.card').first()).toBeVisible();
}

/** Drags with the mouse in small steps, the way a person does. */
async function drag(page: Page, from: Locator, to: Locator, where: 'top' | 'bottom' = 'top') {
  const a = (await from.boundingBox())!;
  const b = (await to.boundingBox())!;
  await page.mouse.move(a.x + a.width / 2, a.y + 20);
  await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2, a.y + 32, { steps: 4 });
  const targetY = where === 'top' ? b.y + 8 : b.y + b.height - 6;
  await page.mouse.move(b.x + b.width / 2, targetY, { steps: 16 });
  await page.waitForTimeout(150);
  await page.mouse.move(b.x + b.width / 2, targetY + 2, { steps: 2 });
  await page.mouse.up();
}

test('dragging to another column changes the stage and probability, and the deals list shows both', async ({ page, request }) => {
  await openBoard(page);
  const name = (await cardNames(page, 'new'))[0];
  await drag(page, cards(page, 'new').first(), cards(page, 'proposal').first());
  await expect(cards(page, 'proposal').filter({ hasText: name })).toHaveCount(1);
  await expect(cards(page, 'proposal').filter({ hasText: name })).toContainText('50%');
  await expect.poll(async () => (await getJson<Deal[]>(request, '/api/deals')).find((d) => d.name === name)?.stage).toBe('proposal');

  await page.goto('/deals');
  const row = page.locator('table.data tbody tr', { hasText: name });
  await expect(row).toContainText('Proposal');
  await expect(row).toContainText('50%');
});

test('a card dropped higher or lower in its own column stays there after a refresh', async ({ page }) => {
  await openBoard(page);
  const before = await cardNames(page, 'new');
  await drag(page, cards(page, 'new').first(), cards(page, 'new').last(), 'bottom');
  const expected = [...before.slice(1), before[0]];
  await expect.poll(() => cardNames(page, 'new')).toEqual(expected);
  await page.reload();
  await expect.poll(() => cardNames(page, 'new')).toEqual(expected);

  await drag(page, cards(page, 'new').last(), cards(page, 'new').first(), 'top');
  await expect.poll(() => cardNames(page, 'new')).toEqual(before);
  await page.reload();
  await expect.poll(() => cardNames(page, 'new')).toEqual(before);
});

test('column and board totals change as soon as a card moves', async ({ page, request }) => {
  const board = await getJson<{ open_value: number; columns: { stage: string; deals: Deal[] }[] }>(request, '/api/pipeline');
  const moving = board.columns[0].deals[0];
  // Hold the server's answer back, to show the board doesn't wait for it.
  await page.route('**/api/deals/*/move', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    await route.continue();
  });
  await openBoard(page);
  const openValue = page.getByTestId('open-value');
  await expect(openValue).toHaveText(`$${board.open_value.toLocaleString('en-US')}`);
  await drag(page, cards(page, 'new').first(), cards(page, 'won').first());
  await expect(openValue).toHaveText(`$${(board.open_value - moving.value).toLocaleString('en-US')}`, { timeout: 1000 });
  await expect(page.getByTestId('column-value-new')).not.toHaveText(`$${board.columns[0].deals.reduce((s, d) => s + d.value, 0).toLocaleString('en-US')}`, { timeout: 1000 });
});

test('a deal added with a column’s + starts at that stage, at the top', async ({ page }) => {
  await openBoard(page);
  await page.getByRole('button', { name: 'Add a deal in Negotiation' }).click();
  const dialog = page.getByRole('dialog', { name: 'New deal' });
  await expect(dialog.getByLabel('Stage')).toHaveValue('negotiation');
  await dialog.getByLabel('Name').fill('Edge analytics trial');
  await pick(page, 'Organization', 'Atlas Financial');
  await dialog.getByLabel('Value (USD)').fill('15000');
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(cards(page, 'negotiation').first()).toContainText('Edge analytics trial');
  await expect(cards(page, 'negotiation').first()).toContainText('75%');
});

test('late cards say Late', async ({ page, request }) => {
  const late = (await getJson<Deal[]>(request, '/api/deals')).filter((d) => d.is_late);
  await openBoard(page);
  for (const deal of late) {
    await expect(page.locator('.card.is-late', { hasText: deal.name }).getByText('Late', { exact: true })).toBeVisible();
  }
});

test('moving to Won sets today as the close date and makes the contact a customer', async ({ page, request }) => {
  const deal = (await getJson<Deal[]>(request, '/api/deals')).find((d) => d.stage === 'negotiation' && d.contact_id)!;
  await openBoard(page);
  await drag(page, cards(page, 'negotiation').filter({ hasText: deal.name }), cards(page, 'won').first());
  await expect.poll(async () => (await getJson<Deal>(request, `/api/deals/${deal.id}`)).stage).toBe('won');
  const updated = await getJson<Deal>(request, `/api/deals/${deal.id}`);
  expect(updated.close_date).toBe(today());
  expect(updated.probability).toBe(100);
  expect((await getJson<{ status: string }>(request, `/api/contacts/${deal.contact_id}`)).status).toBe('customer');
});

test('"Move to stage" works by keyboard alone', async ({ page, request }) => {
  await openBoard(page);
  const name = (await cardNames(page, 'qualified'))[1];
  const menuButton = page.getByRole('button', { name: `Actions for ${name}` });
  await menuButton.focus();
  await page.keyboard.press('Enter');
  await page.getByRole('menuitem', { name: 'Negotiation' }).focus();
  await page.keyboard.press('Enter');
  await expect(cards(page, 'negotiation').first()).toContainText(name);
  await expect.poll(async () => (await getJson<Deal[]>(request, '/api/deals')).find((d) => d.name === name)?.stage).toBe('negotiation');
});

test('a card can be picked up and moved with the keyboard', async ({ page }) => {
  await openBoard(page);
  const name = (await cardNames(page, 'new'))[0];
  await cards(page, 'new').first().focus();
  await page.keyboard.press('Space');
  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(200);
  await page.keyboard.press('Space');
  await expect(cards(page, 'qualified').filter({ hasText: name })).toHaveCount(1);
});

test('Enter on a card opens the deal', async ({ page }) => {
  await openBoard(page);
  const name = (await cardNames(page, 'proposal'))[0];
  await cards(page, 'proposal').first().focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1 })).toContainText(name);
});
