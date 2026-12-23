import { expect, getJson, test, type Deal } from './fixtures';

interface Dashboard {
  headline: { revenue_this_month: number; open_value: number; expected_revenue: number; win_rate: number; won_count: number; lost_count: number };
  follow_ups: { description: string; follow_up_date: string }[];
}
const dollars = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`;

test('the figures match the data, and every chart is there', async ({ page, request }) => {
  const data = await getJson<Dashboard>(request, '/api/dashboard');
  await page.goto('/');
  await expect(page.getByRole('region', { name: 'Revenue won this month' })).toContainText(dollars(data.headline.revenue_this_month));
  await expect(page.getByRole('region', { name: 'Open pipeline', exact: true })).toContainText(dollars(data.headline.open_value));
  await expect(page.getByRole('region', { name: 'Expected revenue' })).toContainText(dollars(data.headline.expected_revenue));
  await expect(page.getByRole('region', { name: 'Win rate' })).toContainText(`${Math.round(data.headline.win_rate * 100)}%`);
  for (const panel of ['Revenue won', 'Open pipeline by stage', 'Deals won and lost', 'Sales funnel', 'Follow-ups', 'Recent activity']) {
    await expect(page.getByRole('heading', { level: 2, name: panel, exact: true })).toBeVisible();
  }
  await expect(page.locator('.recharts-area-curve')).toBeVisible();
  await expect.poll(() => page.locator('.recharts-bar-rectangle').count()).toBeGreaterThan(12);
  await expect(page.locator('.f-bar')).toHaveCount(5);
});

test('winning a deal raises revenue won and the win rate', async ({ page, request }) => {
  const before = await getJson<Dashboard>(request, '/api/dashboard');
  const deal = (await getJson<Deal[]>(request, '/api/deals')).find((d) => d.stage === 'negotiation')!;
  await page.goto(`/deals/${deal.id}`);
  await page.getByRole('list', { name: 'Stage' }).getByRole('button', { name: 'Won' }).click();
  await expect(page.getByRole('list', { name: 'Timeline' })).toContainText('Moved from Negotiation to Won');
  await page.getByRole('navigation').getByRole('link', { name: 'Dashboard' }).click();
  await expect(page.getByRole('region', { name: 'Revenue won this month' })).toContainText(dollars(before.headline.revenue_this_month + deal.value));
  const won = before.headline.won_count + 1;
  const rate = Math.round((won / (won + before.headline.lost_count)) * 100);
  await expect(page.getByRole('region', { name: 'Win rate' })).toContainText(`${rate}%`);
});

test('a new follow-up shows under the right group, and leaves when marked done', async ({ page }) => {
  await page.goto('/contacts');
  await page.locator('table.data tbody tr').first().click();
  const form = page.getByRole('form', { name: 'Log activity' });
  await form.getByLabel('Description').fill('Send the renewal quote');
  const tomorrow = new Date(Date.now() + 86_400_000);
  const pad = (n: number) => String(n).padStart(2, '0');
  await form.getByLabel('Follow-up date').fill(`${tomorrow.getFullYear()}-${pad(tomorrow.getMonth() + 1)}-${pad(tomorrow.getDate())}`);
  await form.getByRole('button', { name: 'Log' }).click();
  await expect(page.getByRole('list', { name: 'Timeline' })).toContainText('Send the renewal quote');

  await page.getByRole('navigation').getByRole('link', { name: 'Dashboard' }).click();
  const nextWeek = page.getByRole('group', { name: 'Next 7 days' });
  await expect(nextWeek).toContainText('Send the renewal quote');
  await nextWeek.getByRole('checkbox', { name: 'Mark done: Send the renewal quote' }).click();
  await expect(page.getByRole('region', { name: 'Follow-ups' })).not.toContainText('Send the renewal quote');
  await expect(page.getByRole('button', { name: 'Undo' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('region', { name: 'Follow-ups' })).not.toContainText('Send the renewal quote');
});
