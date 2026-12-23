import type { Page } from '@playwright/test';
import { expect, getJson, test, type Deal } from './fixtures';

async function log(page: Page, type: 'Note' | 'Call' | 'Email', description: string, followUp?: string) {
  const form = page.getByRole('form', { name: 'Log activity' });
  await form.getByRole('radio', { name: type }).click();
  await form.getByLabel('Description').fill(description);
  if (followUp) await form.getByLabel('Follow-up date').fill(followUp);
  await form.getByRole('button', { name: 'Log' }).click();
  await expect(page.getByRole('list', { name: 'Timeline' }).getByRole('listitem').first()).toContainText(description);
}

test('log a note, call and email on a contact, newest first, with a follow-up', async ({ page }) => {
  await page.goto('/contacts');
  await page.locator('table.data tbody tr').first().click();
  await log(page, 'Note', 'Prefers a call on Fridays');
  await log(page, 'Email', 'Sent the brochure');
  await log(page, 'Call', 'Talked about next year’s budget', '2099-01-15');
  const items = page.getByRole('list', { name: 'Timeline' }).getByRole('listitem');
  await expect(items.nth(0)).toContainText('Talked about next year’s budget');
  await expect(items.nth(0)).toContainText('Follow up 15 Jan 2099');
  await expect(items.nth(1)).toContainText('Sent the brochure');
  await expect(items.nth(2)).toContainText('Prefers a call on Fridays');
  await page.reload();
  await expect(items.nth(0)).toContainText('Talked about next year’s budget');
});

test('log on a deal, see its stage changes, then edit and delete an activity', async ({ page, request }) => {
  const deal = (await getJson<Deal[]>(request, '/api/deals')).find((d) => d.stage === 'negotiation')!;
  await page.goto(`/deals/${deal.id}`);
  const timeline = page.getByRole('list', { name: 'Timeline' });
  await expect(timeline).toContainText('Moved from Proposal to Negotiation');
  await log(page, 'Call', 'Agreed the final price');

  await timeline.getByRole('button', { name: 'Actions for call: Agreed the final price' }).click();
  await page.getByRole('menuitem', { name: 'Edit' }).click();
  const dialog = page.getByRole('dialog', { name: 'Edit activity' });
  await dialog.getByLabel('Description').fill('Agreed the final price, 5% off');
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(timeline.getByRole('listitem').first()).toContainText('Agreed the final price, 5% off');

  // By keyboard: a dialog opened from the menu gives focus back to the "⋯" button,
  // and opening Edit again shows the saved text, not what was typed and cancelled.
  const actions = timeline.getByRole('button', { name: 'Actions for call: Agreed the final price, 5% off' });
  await actions.focus();
  await page.keyboard.press('Enter');
  await page.getByRole('menuitem', { name: 'Edit' }).press('Enter');
  await dialog.getByLabel('Description').fill('Typed, then cancelled');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(actions).toBeFocused();
  await page.keyboard.press('Enter');
  await page.getByRole('menuitem', { name: 'Edit' }).press('Enter');
  await expect(dialog.getByLabel('Description')).toHaveValue('Agreed the final price, 5% off');
  await page.keyboard.press('Escape');

  await actions.click();
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  await expect(page.getByRole('alertdialog')).toContainText(/Delete this call from \d+ \w+\?/);
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click();
  await expect(timeline).not.toContainText('Agreed the final price');
  // Stage changes have no menu: they can't be edited or deleted.
  await expect(timeline.getByRole('listitem').filter({ hasText: 'Moved from' }).first().getByRole('button', { name: /Actions/ })).toHaveCount(0);
});
