import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, vi } from 'vitest';
import type { Dashboard } from '../../api/dashboard';
import {
  dashboard,
  FORM_LISTS,
  freezeToday,
  giveChartsASize,
  savedDeal,
} from '../../test/dashboard';
import { failure, fakeApi, type Routes, renderWithApp } from '../../test/render';
import { DashboardPage } from './DashboardPage';

beforeEach(() => {
  freezeToday();
  giveChartsASize();
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function open(data: Dashboard = dashboard(), more: Routes = {}) {
  const calls = fakeApi({ 'GET /api/dashboard': () => data, ...more });
  renderWithApp(<DashboardPage />);
  return calls;
}

/** The panel or tile with this name, once the dashboard has loaded. */
async function section(name: string) {
  return within(await screen.findByRole('region', { name }));
}

function withHeadline(fields: Partial<Dashboard['headline']>): Dashboard {
  const data = dashboard();
  return { ...data, headline: { ...data.headline, ...fields } };
}

describe('DashboardPage', () => {
  it('shows the title and today, and says it is loading', () => {
    fakeApi({ 'GET /api/dashboard': () => new Promise(() => {}) });
    renderWithApp(<DashboardPage />);

    expect(screen.getByRole('heading', { name: 'Dashboard', level: 1 })).toBeInTheDocument();
    expect(screen.getByText('How sales are going, Wednesday 23 December 2026')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Loading the dashboard…');
    expect(screen.getByRole('button', { name: 'New deal' })).toBeInTheDocument();
  });

  it("shows the server's message when the dashboard can't be loaded", async () => {
    open(dashboard(), { 'GET /api/dashboard': () => failure(500, 'The server had a problem.') });

    expect(await screen.findByRole('alert')).toHaveTextContent('The server had a problem.');
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Dashboard', level: 1 })).toBeInTheDocument();
  });

  it('says so when the server cannot be reached', async () => {
    open(dashboard(), {
      'GET /api/dashboard': () => {
        throw new TypeError('Failed to fetch');
      },
    });

    expect(await screen.findByRole('alert')).toHaveTextContent("Can't reach Accountable's server");
  });

  it('shows the four headline figures', async () => {
    open();

    const revenue = await section('Revenue won this month');
    expect(revenue.getByText('$48,500')).toBeInTheDocument();
    expect(revenue.getByText('$12,400 more than last month')).toBeInTheDocument();

    const pipeline = await section('Open pipeline');
    expect(pipeline.getByText('$210,000')).toBeInTheDocument();
    expect(pipeline.getByText('7 open deals, 2 late')).toBeInTheDocument();

    const expected = await section('Expected revenue');
    expect(expected.getByText('$82,250')).toBeInTheDocument();
    expect(expected.getByText('Value × probability of close')).toBeInTheDocument();

    const winRate = await section('Win rate');
    expect(winRate.getByText('67%')).toBeInTheDocument();
    expect(winRate.getByText('8 won of 12 closed, last 12 months')).toBeInTheDocument();
  });

  it.each([
    ['more than', 48500, 36100, '$12,400 more than last month'],
    ['less than', 20000, 36100, '$16,100 less than last month'],
    ['the same as', 36100, 36100, 'The same as last month'],
  ])('compares this month with last month: %s', async (_case, thisMonth, lastMonth, text) => {
    open(withHeadline({ revenue_this_month: thisMonth, revenue_last_month: lastMonth }));

    expect((await section('Revenue won this month')).getByText(text)).toBeInTheDocument();
  });

  it('counts a single open deal in the singular', async () => {
    open(withHeadline({ open_count: 1, late_count: 0 }));

    expect((await section('Open pipeline')).getByText('1 open deal, 0 late')).toBeInTheDocument();
  });

  it('shows a dash for the win rate when nothing was closed in the last 12 months', async () => {
    open(withHeadline({ win_rate: null, won_count: 0, lost_count: 0 }));

    const winRate = await section('Win rate');
    expect(winRate.getByText('—')).toBeInTheDocument();
    expect(winRate.getByText('No deals closed in the last 12 months')).toBeInTheDocument();
  });

  it('shows 0% as a win rate when every closed deal was lost', async () => {
    open(withHeadline({ win_rate: 0, won_count: 0, lost_count: 3 }));

    const winRate = await section('Win rate');
    expect(winRate.getByText('0%')).toBeInTheDocument();
    expect(winRate.getByText('0 won of 3 closed, last 12 months')).toBeInTheDocument();
  });

  it('shows every panel with the figures it was sent', async () => {
    open();

    expect(
      (await section('Revenue won')).getByText(/December 2026: \$48,500 from 3 deals/),
    ).toBeInTheDocument();
    expect((await section('Open pipeline by stage')).getByText('7 deals')).toBeInTheDocument();
    expect(
      (await section('Deals won and lost')).getByText(/December 2026: 3 won, 1 lost/),
    ).toBeInTheDocument();
    expect((await section('Sales funnel')).getByText('25% · 8 deals')).toBeInTheDocument();
    expect((await section('Follow-ups')).getByText('Send revised proposal')).toBeInTheDocument();
    expect(
      (await section('Recent activity')).getByText('Moved from Proposal to Negotiation'),
    ).toBeInTheDocument();
  });

  it('opens the New deal form, and closes it again without saving on Cancel', async () => {
    const calls = open(dashboard(), FORM_LISTS);
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'New deal' }));
    expect(await screen.findByRole('dialog', { name: 'New deal' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(calls.some((call) => call.method === 'POST')).toBe(false);
  });

  it('saves a new deal and shows the changed figures', async () => {
    let current = dashboard();
    const calls = fakeApi({
      'GET /api/dashboard': () => current,
      'POST /api/deals': (body) => {
        current = {
          ...current,
          headline: { ...current.headline, open_count: 8, open_value: 235000 },
        };
        return savedDeal(body);
      },
      ...FORM_LISTS,
    });
    renderWithApp(<DashboardPage />);
    const user = userEvent.setup();
    expect((await section('Open pipeline')).getByText('$210,000')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'New deal' }));
    await user.type(await screen.findByLabelText(/Name/), 'Renewal');
    await user.click(screen.getByRole('combobox', { name: 'Organization' }));
    await user.click(await screen.findByRole('option', { name: 'Northwind Labs' }));
    await user.type(screen.getByLabelText(/Value/), '25000');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect((await section('Open pipeline')).getByText('$235,000')).toBeInTheDocument();
    expect(calls.find((call) => call.method === 'POST')?.body).toEqual({
      name: 'Renewal',
      organization_id: 1,
      contact_id: null,
      stage: 'new',
      value: 25000,
      close_date: '2027-01-22',
    });
  });
});
