import { expect, getJson, resetData, test } from './fixtures';

test('the reset command brings back the sample data', async ({ page, request }) => {
  const before = await getJson<{ name: string }[]>(request, '/api/organizations');
  await page.goto('/organizations');
  await page.getByRole('button', { name: `Delete ${before[0].name}` }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByRole('cell', { name: before[0].name, exact: true })).toHaveCount(0);

  resetData();
  await page.reload();
  await expect(page.getByRole('cell', { name: before[0].name, exact: true })).toBeVisible();
  expect((await getJson<unknown[]>(request, '/api/organizations')).length).toBe(before.length);
});
