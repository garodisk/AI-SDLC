import type { APIRequestContext, Page } from '@playwright/test';
import { expect, getJson, test, type Deal } from './fixtures';

// The server keeps every time in UTC and the browser shows it in its own time zone. These run in
// browsers whose zone is not the server's (a computer in New York or on a UTC host differs from
// both), because with the same zone on both sides a time that was read the wrong way looks right.

const JUST_NOW = /^(Just now|\d+ minutes? ago)$/;

interface Named {
  id: number;
  name: string;
}

interface Entry {
  description: string;
  occurred_at: string;
  created_at: string;
  updated_at: string;
}

const timeline = (page: Page) => page.getByRole('list', { name: 'Timeline' });
const entry = (page: Page, text: string) => timeline(page).getByRole('listitem').filter({ hasText: text });

/** Logs a note through the form. With no `when`, the field keeps its default, now. */
async function logNote(page: Page, description: string, when?: string) {
  const form = page.getByRole('form', { name: 'Log activity' });
  await form.getByRole('radio', { name: 'Note' }).click();
  await form.getByLabel('Description').fill(description);
  if (when) await form.getByLabel('When').fill(when);
  await form.getByRole('button', { name: 'Log' }).click();
  await expect(entry(page, description)).toBeVisible();
}

/** A time in the browser's own zone, as the "When" field writes it: 2026-12-20T09:00. */
const localTime = (page: Page, minutesFromNow: number) =>
  page.evaluate((offset) => {
    const moment = new Date(Date.now() + offset * 60_000);
    const pad = (n: number) => String(n).padStart(2, '0');
    const day = `${moment.getFullYear()}-${pad(moment.getMonth() + 1)}-${pad(moment.getDate())}`;
    return `${day}T${pad(moment.getHours())}:${pad(moment.getMinutes())}`;
  }, minutesFromNow);

const browserZone = (page: Page) => page.evaluate(() => Intl.DateTimeFormat().resolvedOptions().timeZone);

async function firstContact(request: APIRequestContext) {
  return (await getJson<Named[]>(request, '/api/contacts'))[0];
}

async function savedEntry(request: APIRequestContext, contactId: number, description: string) {
  const { timeline: entries } = await getJson<{ timeline: Entry[] }>(request, `/api/contacts/${contactId}`);
  return entries.find((candidate) => candidate.description === description)!;
}

for (const timezoneId of ['Pacific/Auckland', 'America/Los_Angeles']) {
  test.describe(`a browser in ${timezoneId}`, () => {
    test.use({ timezoneId });

    test('an activity logged with the default When shows as just now, in Recent activity too', async ({
      page,
      request,
    }) => {
      const contact = await firstContact(request);
      await page.goto(`/contacts/${contact.id}`);
      expect(await browserZone(page)).toBe(timezoneId);
      await logNote(page, 'Asked about renewal terms');
      await expect(entry(page, 'Asked about renewal terms').locator('time')).toHaveText(JUST_NOW);

      await page.goto('/');
      const newest = page.getByRole('list', { name: 'Recent activity' }).getByRole('listitem').first();
      await expect(newest).toContainText('Asked about renewal terms');
      await expect(newest.locator('time')).toHaveText(JUST_NOW);
    });

    test('a stage change reads as just now, and sorts between notes a few minutes either side', async ({
      page,
      request,
    }) => {
      const deal = (await getJson<Deal[]>(request, '/api/deals')).find((d) => d.stage === 'proposal')!;
      await page.goto(`/deals/${deal.id}`);
      await logNote(page, 'Earlier note', await localTime(page, -2));
      await logNote(page, 'Later note', await localTime(page, 2));

      await page.getByRole('list', { name: 'Stage' }).getByRole('button', { name: 'Negotiation' }).click();

      const items = timeline(page).getByRole('listitem');
      await expect(items.nth(0)).toContainText('Later note');
      await expect(items.nth(1)).toContainText('Moved from Proposal to Negotiation');
      await expect(items.nth(2)).toContainText('Earlier note');
      await expect(items.nth(1).locator('time')).toHaveText(JUST_NOW);
    });

    test('a time typed into When comes back as the same time, and as one UTC instant in the API', async ({
      page,
      request,
    }) => {
      const contact = await firstContact(request);
      await page.goto(`/contacts/${contact.id}`);
      await logNote(page, 'Planned call', '2026-12-20T09:00');

      const expected = await page.evaluate(() => new Date('2026-12-20T09:00').toISOString());
      const logged = await savedEntry(request, contact.id, 'Planned call');
      expect(logged.occurred_at).toMatch(/Z$/);
      expect(Date.parse(logged.occurred_at)).toBe(Date.parse(expected));

      await timeline(page).getByRole('button', { name: 'Actions for note: Planned call' }).click();
      await page.getByRole('menuitem', { name: 'Edit' }).click();
      const dialog = page.getByRole('dialog', { name: 'Edit activity' });
      await expect(dialog.getByLabel('When')).toHaveValue('2026-12-20T09:00');

      // Something else is edited, so the save is real, and When is left alone.
      await dialog.getByLabel('Description').fill('Planned call, with the team');
      await dialog.getByRole('button', { name: 'Save' }).click();
      await expect(entry(page, 'Planned call, with the team')).toBeVisible();
      const saved = await savedEntry(request, contact.id, 'Planned call, with the team');
      expect(saved.occurred_at).toBe(logged.occurred_at);
    });

    test('the instant the API holds is the instant it happened, whatever the zone', async ({ page, request }) => {
      const contact = await firstContact(request);
      await page.goto(`/contacts/${contact.id}`);
      await logNote(page, 'Quick note');
      const browserNow = await page.evaluate(() => Date.now());

      const saved = await savedEntry(request, contact.id, 'Quick note');
      for (const time of [saved.occurred_at, saved.created_at, saved.updated_at]) {
        expect(time).toMatch(/Z$/);
        const asTheBrowserReadsIt = await page.evaluate((value) => new Date(value).getTime(), time);
        expect(Math.abs(asTheBrowserReadsIt - browserNow)).toBeLessThan(2 * 60_000);
      }
    });
  });
}
