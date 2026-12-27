import type { APIRequestContext, Page } from '@playwright/test';
import { expect, getJson, pick, test, TEST_PERSON, type Deal } from './fixtures';

const SAMPLE_DATA = 'Sample data';

type Kind = 'organizations' | 'contacts' | 'deals';
interface Named {
  id: number;
  name: string;
}

const details = (page: Page) => page.getByRole('region', { name: 'Details' });
const timelineItems = (page: Page) => page.getByRole('list', { name: 'Timeline' }).getByRole('listitem');
const recentActivity = (page: Page) => page.getByRole('list', { name: 'Recent activity' }).getByRole('listitem');

/** What the Details panel says about who added the record and who last changed it. */
const authors = (added: string, changed: string) =>
  new RegExp(`Added by\\s*${added}\\s*Last changed by\\s*${changed}`);

async function openRecord(page: Page, request: APIRequestContext, kind: Kind, name: string) {
  const records = await getJson<Named[]>(request, `/api/${kind}`);
  await page.goto(`/${kind}/${records.find((record) => record.name === name)!.id}`);
}

test('sample records, and the activities that came with them, show "Sample data"', async ({ page, request }) => {
  for (const kind of ['organizations', 'contacts', 'deals'] as const) {
    const [first] = await getJson<Named[]>(request, `/api/${kind}`);
    await page.goto(`/${kind}/${first.id}`);
    await expect(details(page)).toContainText(authors(SAMPLE_DATA, SAMPLE_DATA));
  }

  const deal = (await getJson<Deal[]>(request, '/api/deals')).find((d) => d.stage === 'negotiation')!;
  await page.goto(`/deals/${deal.id}`);
  await expect(timelineItems(page).first()).toContainText(`Added by ${SAMPLE_DATA}`);

  await page.goto('/');
  await expect(recentActivity(page)).toHaveText(Array(10).fill(new RegExp(`Added by\\s*${SAMPLE_DATA}`)));
});

test('an organization, a contact and a deal added in the browser show who added them', async ({ page, request }) => {
  await page.goto('/organizations');
  await page.getByRole('button', { name: 'New organization' }).click();
  let dialog = page.getByRole('dialog', { name: 'New organization' });
  await dialog.getByLabel('Name').fill('Zephyr Robotics');
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(dialog).toBeHidden();

  await page.goto('/contacts');
  await page.getByRole('button', { name: 'New contact' }).click();
  dialog = page.getByRole('dialog', { name: 'New contact' });
  await dialog.getByLabel('Name').fill('Ada Lovelace');
  await dialog.getByLabel('Email').fill('ada@example.org');
  await pick(page, 'Organization', 'Zephyr Robotics');
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(dialog).toBeHidden();

  await page.goto('/deals');
  await page.getByRole('button', { name: 'New deal' }).click();
  dialog = page.getByRole('dialog', { name: 'New deal' });
  await dialog.getByLabel('Name').fill('Zephyr pilot');
  await pick(page, 'Organization', 'Zephyr Robotics');
  await dialog.getByLabel('Value (USD)').fill('42000');
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(dialog).toBeHidden();

  for (const [kind, name] of [['organizations', 'Zephyr Robotics'], ['contacts', 'Ada Lovelace'], ['deals', 'Zephyr pilot']] as const) {
    await openRecord(page, request, kind, name);
    await expect(details(page), name).toContainText(authors(TEST_PERSON, TEST_PERSON));
  }
});

test('an edit makes the person who saved it the last to change the record, and nothing else', async ({ page, request }) => {
  const [organization] = await getJson<Named[]>(request, '/api/organizations');
  await page.goto('/organizations');
  await page.getByRole('button', { name: `Edit ${organization.name}` }).click();
  await page.getByRole('dialog').getByLabel('Website').fill('edited.example.org');
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Organization saved', { exact: true })).toBeVisible();

  await page.goto(`/organizations/${organization.id}`);
  await expect(details(page)).toContainText('edited.example.org');
  await expect(details(page)).toContainText(authors(SAMPLE_DATA, TEST_PERSON));
});

test('a logged activity shows who logged it, on the timeline and on the dashboard', async ({ page, request }) => {
  const [contact] = await getJson<Named[]>(request, '/api/contacts');
  await page.goto(`/contacts/${contact.id}`);
  const form = page.getByRole('form', { name: 'Log activity' });
  await form.getByRole('radio', { name: 'Note' }).click();
  await form.getByLabel('Description').fill('Asked for a quote');
  await form.getByRole('button', { name: 'Log' }).click();

  const newest = timelineItems(page).first();
  await expect(newest).toContainText('Asked for a quote');
  await expect(newest).toContainText(`Added by ${TEST_PERSON}`);
  await page.reload();
  await expect(timelineItems(page).first()).toContainText(`Added by ${TEST_PERSON}`);

  await page.goto('/');
  await expect(recentActivity(page).first()).toContainText('Asked for a quote');
  await expect(recentActivity(page).first()).toContainText(`Added by ${TEST_PERSON}`);
});
