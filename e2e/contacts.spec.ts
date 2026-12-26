import { expect, firstCellTexts, pick, tableRows, test } from './fixtures';

test('add a lead, a qualified contact and a customer, then filter by status', async ({ page }) => {
  await page.goto('/contacts');
  for (const [name, status] of [['Ada Lovelace', 'Lead'], ['Grace Hopper', 'Qualified'], ['Katherine Johnson', 'Customer']]) {
    await page.getByRole('button', { name: 'New contact' }).click();
    const dialog = page.getByRole('dialog', { name: 'New contact' });
    await dialog.getByLabel('Name').fill(name);
    await dialog.getByLabel('Email').fill(`${name.split(' ')[0].toLowerCase()}@example.org`);
    await dialog.getByLabel('Status').selectOption({ label: status });
    await pick(page, 'Organization', 'Northwind Labs');
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect(dialog).toBeHidden();
  }
  const filters = page.getByRole('group', { name: 'Filter by status' });
  await filters.getByRole('button', { name: /^Customer/ }).click();
  await expect(page.getByRole('cell', { name: 'Katherine Johnson', exact: true })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'Ada Lovelace', exact: true })).toHaveCount(0);
  await filters.getByRole('button', { name: /^Lead/ }).click();
  await expect(page.getByRole('cell', { name: 'Ada Lovelace', exact: true })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'Grace Hopper', exact: true })).toHaveCount(0);
  await page.reload();
  await expect(page).toHaveURL(/status=lead/);
  await expect(page.getByRole('cell', { name: 'Ada Lovelace', exact: true })).toBeVisible();
});

test('search, sort, edit and delete a contact', async ({ page }) => {
  await page.goto('/contacts');
  await expect(tableRows(page).first()).toBeVisible(); // firstCellTexts doesn't wait for the rows to load
  const names = await firstCellTexts(page);
  expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' })));
  await page.getByRole('button', { name: /^Name/ }).click();
  expect((await firstCellTexts(page))[0]).toBe(names[names.length - 1]);

  const target = names[3];
  await page.getByRole('searchbox', { name: 'Search contacts' }).fill(target.toUpperCase());
  await expect(page.locator('table.data tbody tr')).toHaveCount(1);
  await page.getByRole('button', { name: `Edit ${target}` }).click();
  await page.getByRole('dialog').getByLabel('Job title').fill('Chief Revenue Officer');
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('cell', { name: 'Chief Revenue Officer', exact: true })).toBeVisible();

  await page.getByRole('button', { name: `Delete ${target}` }).click();
  await expect(page.getByRole('alertdialog')).toContainText(`Delete ${target}?`);
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click();
  await page.reload();
  await page.getByRole('searchbox', { name: 'Search contacts' }).fill(target);
  await expect(page.getByText(`No matches for “${target}”`)).toBeVisible();
});

test('the contact page shows the organization, deals and timeline', async ({ page }) => {
  await page.goto('/contacts?status=customer');
  await page.locator('table.data tbody tr').first().click();
  await expect(page.getByRole('region', { name: 'Details' }).getByRole('link').first()).toBeVisible();
  await expect(page.getByRole('region', { name: 'Deals' }).getByRole('listitem').first()).toBeVisible();
  await expect(page.getByRole('list', { name: 'Timeline' }).getByRole('listitem').first()).toBeVisible();
});
