import { expect, firstCellTexts, getJson, test } from './fixtures';

test('add, search, sort, edit and delete an organization', async ({ page }) => {
  await page.goto('/organizations');
  await page.getByRole('button', { name: 'New organization' }).click();
  const dialog = page.getByRole('dialog', { name: 'New organization' });
  await dialog.getByLabel('Name').fill('Zephyr Robotics');
  await dialog.getByLabel('Website').fill('zephyr.dev');
  await dialog.getByLabel('Industry').selectOption('Manufacturing');
  await dialog.getByRole('button', { name: 'Save' }).click();
  // Exact, because the toast also puts "Notification Organization saved" in a hidden live region.
  await expect(page.getByText('Organization saved', { exact: true })).toBeVisible();
  await expect(dialog).toBeHidden();

  await page.getByRole('searchbox', { name: 'Search organizations' }).fill('zephyr');
  await expect(page.locator('table.data tbody tr')).toHaveCount(1);
  await expect(page.locator('table.data tbody tr')).toContainText('zephyr.dev');
  await page.getByRole('searchbox', { name: 'Search organizations' }).fill('');

  // Name is sorted A–Z by default; clicking reverses it.
  let names = await firstCellTexts(page);
  expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' })));
  await page.getByRole('button', { name: /^Name/ }).click();
  names = await firstCellTexts(page);
  expect(names[0]).toBe('Zephyr Robotics');

  await page.getByRole('button', { name: 'Edit Zephyr Robotics' }).click();
  await page.getByRole('dialog').getByLabel('Name').fill('Zephyr Robotics Ltd');
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
  await page.reload();
  await expect(page.getByRole('cell', { name: 'Zephyr Robotics Ltd', exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Delete Zephyr Robotics Ltd' }).click();
  const confirm = page.getByRole('alertdialog');
  await expect(confirm).toContainText("Delete Zephyr Robotics Ltd? This can't be undone.");
  await expect(confirm.getByRole('button', { name: 'Cancel' })).toBeFocused();
  await confirm.getByRole('button', { name: 'Delete' }).click();
  await page.reload();
  await expect(page.getByRole('cell', { name: 'Zephyr Robotics Ltd', exact: true })).toHaveCount(0);
});

test('the delete dialog shows what happens to linked records', async ({ page, request }) => {
  const orgs = await getJson<{ id: number; name: string; contact_count: number; open_deal_count: number }[]>(request, '/api/organizations');
  const org = orgs.find((o) => o.contact_count > 1)!;
  await page.goto('/organizations');
  await page.getByRole('button', { name: `Delete ${org.name}` }).click();
  await expect(page.getByRole('alertdialog')).toContainText(`Its ${org.contact_count} contacts will be kept, with no organization.`);
  await page.getByRole('alertdialog').getByRole('button', { name: 'Cancel' }).click();
});

test('the organization page shows its contacts and deals', async ({ page, request }) => {
  const orgs = await getJson<{ id: number; name: string }[]>(request, '/api/organizations');
  const detail = await getJson<{ contacts: { name: string }[]; deals: { name: string }[] }>(request, `/api/organizations/${orgs[0].id}`);
  await page.goto('/organizations');
  await page.getByRole('link', { name: orgs[0].name }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(orgs[0].name);
  for (const contact of detail.contacts) await expect(page.getByRole('link', { name: contact.name })).toBeVisible();
  for (const deal of detail.deals) await expect(page.getByRole('link', { name: deal.name })).toBeVisible();
});
