import type { Page } from '@playwright/test';
import { expect, getJson, tableRows, test } from './fixtures';

const searchBox = (page: Page) => page.getByRole('combobox', { name: 'Search all records' });
const resultList = (page: Page) => page.getByRole('listbox', { name: 'Search results' });

const swapCase = (text: string) =>
  [...text].map((char) => (char === char.toUpperCase() ? char.toLowerCase() : char.toUpperCase())).join('');

/** Part of a name, from inside it and in the other case, the way someone remembers it. */
const partOf = (name: string) => swapCase(name.slice(1, -1).trim());

interface Named {
  id: number;
  name: string;
}

const KINDS = [
  { kind: 'organizations', group: 'Organizations', from: '/pipeline' },
  { kind: 'contacts', group: 'Contacts', from: '/deals' },
  { kind: 'deals', group: 'Deals', from: '/organizations' },
] as const;

for (const { kind, group, from } of KINDS) {
  test(`part of a name in another case finds a record in ${group}, and its result opens the page`, async ({
    page,
    request,
  }) => {
    const [record] = await getJson<Named[]>(request, `/api/${kind}`);
    await page.goto(from);
    await searchBox(page).fill(partOf(record.name));

    const result = resultList(page)
      .getByRole('group', { name: group })
      .getByRole('option')
      .filter({ has: page.getByText(record.name, { exact: true }) });
    await expect(result).toBeVisible();
    await result.click();

    await expect(page).toHaveURL((url) => url.pathname === `/${kind}/${record.id}`);
    await expect(page.getByRole('heading', { level: 1, name: record.name })).toBeVisible();
    await expect(searchBox(page)).toHaveValue('');
    await expect(resultList(page)).toBeHidden();
  });
}

test('the arrow keys move through the results across the groups, and Enter opens the highlighted one', async ({
  page,
}) => {
  await page.goto('/');
  const search = searchBox(page);
  await search.fill('a');
  const groups = resultList(page).getByRole('group');
  await expect(groups).toHaveCount(3);
  await expect(groups.nth(0)).toHaveAccessibleName('Organizations');
  await expect(groups.nth(1)).toHaveAccessibleName('Contacts');
  await expect(groups.nth(2)).toHaveAccessibleName('Deals');

  const options = resultList(page).getByRole('option');
  const highlighted = resultList(page).getByRole('option', { selected: true });
  await search.press('ArrowDown');
  await expect(highlighted).toHaveCount(1);
  await expect(options.nth(0)).toHaveAttribute('aria-selected', 'true');
  await search.press('ArrowDown');
  await expect(options.nth(1)).toHaveAttribute('aria-selected', 'true');
  await search.press('ArrowUp');
  await expect(options.nth(0)).toHaveAttribute('aria-selected', 'true');
  await expect(search).toBeFocused();

  const organizations = await groups.nth(0).getByRole('option').count();
  for (let i = 0; i < organizations; i++) await search.press('ArrowDown');
  await expect(groups.nth(1).getByRole('option').first()).toHaveAttribute('aria-selected', 'true');
  await expect(search).toHaveAttribute('aria-activedescendant', (await highlighted.getAttribute('id'))!);

  const href = (await highlighted.getAttribute('href'))!;
  await search.press('Enter');
  await expect(page).toHaveURL((url) => url.pathname === href);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(search).toHaveValue('');
});

test('Escape closes the list', async ({ page }) => {
  await page.goto('/');
  await searchBox(page).fill('a');
  await expect(resultList(page)).toBeVisible();
  await searchBox(page).press('Escape');
  await expect(resultList(page)).toBeHidden();
});

test('a search with no match says so', async ({ page }) => {
  await page.goto('/');
  await searchBox(page).fill('zzqxv');
  await expect(page.getByText('No matches for “zzqxv”')).toBeVisible();
  await expect(page.getByRole('option')).toHaveCount(0);
});

test('the filter boxes on the tables and the Pipeline still filter only their own page', async ({
  page,
  request,
}) => {
  for (const [path, label, kind] of [
    ['/organizations', 'Search organizations', 'organizations'],
    ['/contacts', 'Search contacts', 'contacts'],
    ['/deals', 'Search deals', 'deals'],
  ] as const) {
    const [record] = await getJson<Named[]>(request, `/api/${kind}`);
    await page.goto(path);
    await expect(tableRows(page).first()).toBeVisible();
    const total = await tableRows(page).count();

    const filter = page.getByRole('searchbox', { name: label });
    await filter.fill(record.name.toUpperCase());
    await expect(tableRows(page), `${path} filtered`).not.toHaveCount(total);
    await expect(tableRows(page).filter({ hasText: record.name }).first()).toBeVisible();
    await expect(searchBox(page)).toHaveValue('');
    await expect(resultList(page)).toBeHidden();
    await filter.fill('');
    await expect(tableRows(page)).toHaveCount(total);

    await searchBox(page).fill('zzqxv');
    await expect(page.getByText('No matches for “zzqxv”')).toBeVisible();
    await expect(tableRows(page), `${path} untouched by the top bar`).toHaveCount(total);
    await expect(filter).toHaveValue('');
    await searchBox(page).fill('');
  }

  await page.goto('/pipeline');
  await expect(page.locator('.card').first()).toBeVisible();
  const total = await page.locator('.card').count();
  const [deal] = await getJson<Named[]>(request, '/api/deals');
  await page.getByRole('searchbox', { name: 'Search the board' }).fill(deal.name.toUpperCase());
  await expect(page.locator('.card')).not.toHaveCount(total);
  await expect(page.locator('.card').filter({ hasText: deal.name }).first()).toBeVisible();
  await expect(searchBox(page)).toHaveValue('');
  await expect(resultList(page)).toBeHidden();
  await page.getByRole('searchbox', { name: 'Search the board' }).fill('');
  await expect(page.locator('.card')).toHaveCount(total);

  await searchBox(page).fill('zzqxv');
  await expect(page.getByText('No matches for “zzqxv”')).toBeVisible();
  await expect(page.locator('.card')).toHaveCount(total);
});
