import { expect, getJson, pick, test, today, type Deal } from './fixtures';

test('add, search, sort, edit and delete a deal', async ({ page }) => {
  await page.goto('/deals');
  await page.getByRole('button', { name: 'New deal' }).click();
  const dialog = page.getByRole('dialog', { name: 'New deal' });
  await dialog.getByLabel('Name').fill('Quantum dashboard pilot');
  await pick(page, 'Organization', 'Atlas Financial');
  await dialog.getByLabel('Stage').selectOption({ label: 'Proposal' });
  await expect(dialog.getByLabel('Probability of close (%)')).toHaveValue('50');
  await dialog.getByLabel('Value (USD)').fill('42000');
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(dialog).toBeHidden();

  await page.getByRole('searchbox', { name: 'Search deals' }).fill('quantum');
  const row = page.locator('table.data tbody tr');
  await expect(row).toHaveCount(1);
  await expect(row).toContainText('$42,000');
  await expect(row).toContainText('50%');
  await expect(row).toContainText('$21,000');

  await page.getByRole('button', { name: 'Edit Quantum dashboard pilot' }).click();
  await page.getByRole('dialog').getByLabel('Value (USD)').fill('50000');
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
  await page.reload();
  await page.getByRole('searchbox', { name: 'Search deals' }).fill('quantum');
  await expect(page.locator('table.data tbody tr')).toContainText('$50,000');

  await page.getByRole('button', { name: 'Delete Quantum dashboard pilot' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByText('No matches for “quantum”')).toBeVisible();
});

test('sorts by value as numbers, and filters open, won and lost', async ({ page }) => {
  await page.goto('/deals');
  await page.getByRole('button', { name: /^Value/ }).click();
  const values = (await page.locator('table.data tbody tr td:nth-child(5)').allInnerTexts()).map((v) => Number(v.replace(/[$,]/g, '')));
  expect(values).toEqual([...values].sort((a, b) => a - b));
  const filters = page.getByRole('group', { name: 'Filter by stage' });
  await filters.getByRole('button', { name: /^Won/ }).click();
  await expect(page.locator('table.data tbody tr').first()).toContainText('Won');
  await filters.getByRole('button', { name: /^All/ }).click();
  await expect.poll(() => page.locator('table.data tbody tr').count()).toBeGreaterThan(40);
});

test('search matches the stage and close date as shown, and sorts stages in order', async ({ page, request }) => {
  const open = await getJson<Deal[]>(request, '/api/deals');
  const negotiating = open.filter((d) => d.stage === 'negotiation');
  expect(negotiating.length).toBeGreaterThan(0);
  await page.goto('/deals');
  const search = page.getByRole('searchbox', { name: 'Search deals' });
  const rows = page.locator('table.data tbody tr');

  await search.fill('negotiation');
  await expect(rows).toHaveCount(negotiating.length);
  await search.fill('3'); // was the stage's number; no open deal has "3" only in its stage
  for (const text of await rows.allInnerTexts()) expect(text).toContain('3');

  const shown = await rows.first().locator('td:nth-child(8)').innerText();
  await search.fill(shown.slice(0, 11)); // "12 Mar 2026"
  await expect(rows.first()).toBeVisible();

  await search.fill('');
  await page.getByRole('button', { name: /^Stage/ }).click();
  const stages = await page.locator('table.data tbody tr td:nth-child(4)').allInnerTexts();
  const order = ['New', 'Qualified', 'Proposal', 'Negotiation'];
  const ranks = stages.map((s) => order.findIndex((label) => s.includes(label)));
  expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
});

test('late deals stand out', async ({ page, request }) => {
  const late = (await getJson<Deal[]>(request, '/api/deals')).filter((d) => d.is_late);
  expect(late.length).toBeGreaterThanOrEqual(3);
  await page.goto('/deals');
  const row = page.locator('table.data tbody tr', { hasText: late[0].name });
  await expect(row.getByText('Late', { exact: true })).toBeVisible();
});

test('the deal page shows details and timeline, and its stage control writes a timeline entry', async ({ page, request }) => {
  const deal = (await getJson<Deal[]>(request, '/api/deals')).find((d) => d.stage === 'proposal' && d.contact_id)!;
  await page.goto(`/deals/${deal.id}`);
  await expect(page.getByRole('heading', { level: 1 })).toContainText(deal.name);
  await expect(page.getByRole('region', { name: 'Details' })).toContainText('50%');
  await page.getByRole('list', { name: 'Stage' }).getByRole('button', { name: 'Won' }).click();
  await expect(page.getByRole('list', { name: 'Timeline' }).getByRole('listitem').first()).toContainText('Moved from Proposal to Won');
  await page.reload();
  await expect(page.getByRole('region', { name: 'Details' })).toContainText('100%');
  const updated = await getJson<Deal>(request, `/api/deals/${deal.id}`);
  expect(updated.close_date).toBe(today());
  const contact = await getJson<{ status: string }>(request, `/api/contacts/${deal.contact_id}`);
  expect(contact.status).toBe('customer');
});
