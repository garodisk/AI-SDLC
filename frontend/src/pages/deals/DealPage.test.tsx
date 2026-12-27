import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import type { Activity } from '../../api/activities';
import type { Deal } from '../../api/deals';
import { contact, dealsServer, organization, renderDealPages } from '../../test/dealPages';
import { activity, deal } from '../../test/fixtures';
import { failure, fakeApi, type Routes } from '../../test/render';

beforeEach(() => vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-23T10:30:00') }));
afterEach(() => vi.useRealTimers());

const renewal = deal({
  id: 3,
  name: 'Annual renewal',
  contact_id: 5,
  contact_name: 'Maya Chen',
  stage: 'proposal',
  value: 48500,
  close_date: '2027-01-31',
});

const stageChange = activity({
  id: 71,
  type: 'stage_change',
  contact_id: null,
  deal_id: 3,
  description: 'Moved from Qualified to Proposal',
  occurred_at: '2026-12-22T09:00:00',
});
const note = activity({
  id: 72,
  type: 'note',
  contact_id: null,
  deal_id: 3,
  description: 'Sent the revised quote',
  occurred_at: '2026-12-23T10:00:00',
});

function setup(
  options: { deal?: Deal; timeline?: Activity[]; routes?: Routes; url?: string } = {},
) {
  const current = options.deal ?? renewal;
  const timelines = { [current.id]: options.timeline ?? [stageChange, note] };
  const calls = fakeApi({
    ...dealsServer([current], timelines),
    'GET /api/organizations': () => [organization()],
    'GET /api/contacts': () => [contact({ id: 5 })],
    ...options.routes,
  });
  renderDealPages(options.url ?? `/deals/${current.id}`);
  return { calls, timelines, user: userEvent.setup() };
}

const location = () => screen.getByRole('status', { name: 'Location' });
const heading = () => screen.getByRole('heading', { level: 1 });
const stage = (name: string) =>
  within(screen.getByRole('list', { name: 'Stage' })).getByRole('button', { name });

/** The Details panel as { Value: '$48,500', ... }. */
function details() {
  const panel = screen.getByRole('region', { name: 'Details' });
  const terms = within(panel).getAllByRole('term');
  const values = within(panel).getAllByRole('definition');
  return Object.fromEntries(terms.map((term, i) => [term.textContent, values[i].textContent]));
}

async function showDeal() {
  await screen.findByRole('heading', { level: 1 });
}

describe('DealPage', () => {
  it("shows the deal's name, stage and organization in the header", async () => {
    setup();
    await showDeal();
    expect(heading()).toHaveTextContent('Annual renewal Proposal');
    expect(within(screen.getByRole('banner')).getByText('Northwind Labs')).toBeInTheDocument();
    expect(screen.queryByText('Late')).not.toBeInTheDocument();
  });

  it('lists the details of an open deal', async () => {
    setup();
    await showDeal();
    expect(details()).toEqual({
      Organization: 'Northwind Labs',
      'Main contact': 'Maya Chen',
      Value: '$48,500',
      Probability: '50%',
      'Expected revenue': '$24,250',
      'Expected close': '31 Jan 2027',
      'Added by': 'Sample data',
      'Last changed by': 'Sample data',
    });
  });

  it('shows who added the deal and who last changed it', async () => {
    setup({ deal: { ...renewal, added_by: 'Maya Chen', changed_by: 'Dan Whitaker' } });
    await showDeal();
    expect(details()).toMatchObject({
      'Added by': 'Maya Chen',
      'Last changed by': 'Dan Whitaker',
    });
  });

  it('shows a sample deal that a person has since changed', async () => {
    setup({ deal: { ...renewal, added_by: null, changed_by: 'Maya Chen' } });
    await showDeal();
    expect(details()).toMatchObject({
      'Added by': 'Sample data',
      'Last changed by': 'Maya Chen',
    });
  });

  it('links to the organization and the main contact', async () => {
    const { user } = setup();
    await showDeal();
    const panel = screen.getByRole('region', { name: 'Details' });
    expect(within(panel).getByRole('link', { name: 'Maya Chen' })).toHaveAttribute(
      'href',
      '/contacts/5',
    );
    await user.click(within(panel).getByRole('link', { name: 'Northwind Labs' }));
    expect(location()).toHaveTextContent('/organizations/1');
    expect(screen.getByText('Some other page')).toBeInTheDocument();
  });

  it('shows a dash when the deal has no main contact', async () => {
    setup({ deal: deal({ id: 3, contact_id: null, contact_name: null }) });
    await showDeal();
    expect(details()['Main contact']).toBe('—');
  });

  it('shows a closed deal with its close date and no expected revenue', async () => {
    setup({ deal: deal({ id: 3, stage: 'won', close_date: '2026-10-05', value: 20000 }) });
    await showDeal();
    expect(heading()).toHaveTextContent('Won');
    expect(details()).toMatchObject({
      Probability: '100%',
      'Expected revenue': '—',
      Closed: '5 Oct 2026',
    });
    expect(details()).not.toHaveProperty('Expected close');
  });

  it('tags a late deal in the header and by its close date', async () => {
    setup({ deal: deal({ id: 3, close_date: '2026-11-30', is_late: true }) });
    await showDeal();
    expect(within(heading()).getByText('Late')).toBeInTheDocument();
    expect(details()['Expected close']).toBe('30 Nov 2026 (late)');
  });

  describe('the stage control', () => {
    it('moves the deal to another stage, and the page follows the stage rules', async () => {
      const { calls, user } = setup();
      await showDeal();

      await user.click(stage('Negotiation'));

      expect(await screen.findByText('Moved to Negotiation')).toBeInTheDocument();
      await waitFor(() => expect(heading()).toHaveTextContent('Annual renewal Negotiation'));
      expect(stage('Negotiation')).toHaveAttribute('aria-current', 'step');
      expect(details()).toMatchObject({ Probability: '75%', 'Expected revenue': '$36,375' });
      expect(calls.find((call) => call.method === 'PUT')!.body).toMatchObject({
        stage: 'negotiation',
        value: 48500,
      });
    });

    it('closes the deal as of today when it is moved to Won', async () => {
      const { user } = setup();
      await showDeal();

      await user.click(stage('Won'));

      expect(await screen.findByText('Moved to Won')).toBeInTheDocument();
      await waitFor(() => expect(details()).toHaveProperty('Closed', '23 Dec 2026'));
      expect(details()).toMatchObject({ Probability: '100%', 'Expected revenue': '—' });
      expect(heading()).toHaveTextContent('Won');
    });

    it('closes the deal as of today when it is moved to Lost, with no probability', async () => {
      const { user } = setup();
      await showDeal();

      await user.click(stage('Lost'));

      expect(await screen.findByText('Moved to Lost')).toBeInTheDocument();
      await waitFor(() => expect(details()).toHaveProperty('Closed', '23 Dec 2026'));
      expect(details()).toMatchObject({ Probability: '0%', 'Expected revenue': '—' });
    });

    it('keeps the old close date when a closed deal is reopened, which makes it late', async () => {
      const closed = deal({ id: 3, stage: 'won', value: 20000, close_date: '2026-10-05' });
      const { user } = setup({ deal: closed });
      await showDeal();

      await user.click(stage('Negotiation'));

      await waitFor(() => expect(heading()).toHaveTextContent('Negotiation'));
      expect(details()).toMatchObject({
        Probability: '75%',
        'Expected close': '5 Oct 2026 (late)',
      });
      expect(within(heading()).getByText('Late')).toBeInTheDocument();
    });

    it('shows the server message when the move is refused, leaving the deal where it was', async () => {
      const { user } = setup({
        routes: { 'PUT /api/deals/3': () => failure(422, 'That deal cannot move right now.') },
      });
      await showDeal();

      await user.click(stage('Qualified'));

      expect(await screen.findByText('That deal cannot move right now.')).toBeInTheDocument();
      expect(stage('Proposal')).toHaveAttribute('aria-current', 'step');
      expect(heading()).toHaveTextContent('Proposal');
    });
  });

  describe('the timeline', () => {
    it('shows the deal’s activities and stage changes', async () => {
      setup();
      await showDeal();
      const timeline = screen.getByRole('list', { name: 'Timeline' });
      expect(within(timeline).getByText('Moved from Qualified to Proposal')).toBeInTheDocument();
      expect(within(timeline).getByText('Yesterday')).toBeInTheDocument();
      expect(within(timeline).getByText('Sent the revised quote')).toBeInTheDocument();
      expect(within(timeline).getByText('30 minutes ago')).toBeInTheDocument();
    });

    it('shows who added each entry, including who moved the stage', async () => {
      setup({
        timeline: [
          { ...note, added_by: 'Maya Chen' },
          { ...stageChange, added_by: 'Dan Whitaker' },
        ],
      });
      await showDeal();
      const [noteEntry, stageEntry] = within(
        screen.getByRole('list', { name: 'Timeline' }),
      ).getAllByRole('listitem');
      expect(noteEntry).toHaveTextContent('Maya Chen');
      expect(stageEntry).toHaveTextContent('Dan Whitaker');
    });

    it('says when nothing has been logged', async () => {
      setup({ timeline: [] });
      await showDeal();
      expect(
        screen.getByText('Nothing logged yet. Log a note, call or email above.'),
      ).toBeInTheDocument();
      expect(screen.getByRole('form', { name: 'Log activity' })).toBeInTheDocument();
    });

    it('logs an activity on this deal, and it joins the timeline', async () => {
      const logged = activity({
        id: 73,
        type: 'call',
        contact_id: null,
        deal_id: 3,
        description: 'Agreed the budget',
        occurred_at: '2026-12-23T10:30:00',
      });
      const timeline = [stageChange];
      const { calls, user } = setup({
        timeline,
        routes: {
          'POST /api/activities': () => {
            timeline.unshift(logged);
            return logged;
          },
        },
      });
      await showDeal();

      const form = screen.getByRole('form', { name: 'Log activity' });
      await user.click(within(form).getByRole('radio', { name: 'Call' }));
      await user.type(within(form).getByLabelText(/Description/), 'Agreed the budget');
      await user.click(within(form).getByRole('button', { name: 'Log' }));

      expect(await screen.findByText('Call logged')).toBeInTheDocument();
      expect(
        await within(screen.getByRole('list', { name: 'Timeline' })).findByText(
          'Agreed the budget',
        ),
      ).toBeInTheDocument();
      expect(calls.find((call) => call.method === 'POST')!.body).toMatchObject({
        type: 'call',
        deal_id: 3,
        contact_id: null,
        description: 'Agreed the budget',
      });
    });
  });

  describe('editing', () => {
    it('edits the deal in a dialog, and the page shows the change', async () => {
      const { calls, user } = setup();
      await showDeal();

      await user.click(screen.getByRole('button', { name: 'Edit' }));
      const dialog = await screen.findByRole('dialog', { name: 'Edit deal' });
      expect(within(dialog).getByLabelText(/Name/)).toHaveValue('Annual renewal');
      await user.clear(within(dialog).getByLabelText(/Name/));
      await user.type(within(dialog).getByLabelText(/Name/), 'Renewal 2027');
      await user.click(within(dialog).getByRole('button', { name: 'Save' }));

      expect(await screen.findByText('Deal saved')).toBeInTheDocument();
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      await waitFor(() => expect(heading()).toHaveTextContent('Renewal 2027'));
      const put = calls.find((call) => call.method === 'PUT')!;
      expect(put.path).toBe('/api/deals/3');
      expect(put.body).toMatchObject({ name: 'Renewal 2027', stage: 'proposal', value: 48500 });
    });

    it('leaves the deal alone when the edit is cancelled', async () => {
      const { calls, user } = setup();
      await showDeal();
      await user.click(screen.getByRole('button', { name: 'Edit' }));
      await user.click(await screen.findByRole('button', { name: 'Cancel' }));
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      expect(calls.some((call) => call.method === 'PUT')).toBe(false);
      expect(heading()).toHaveTextContent('Annual renewal');
    });

    it('opens the form afresh each time', async () => {
      const { user } = setup();
      await showDeal();
      await user.click(screen.getByRole('button', { name: 'Edit' }));
      let dialog = await screen.findByRole('dialog', { name: 'Edit deal' });
      await user.type(within(dialog).getByLabelText(/Name/), ' (draft)');
      await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

      await user.click(screen.getByRole('button', { name: 'Edit' }));
      dialog = await screen.findByRole('dialog', { name: 'Edit deal' });
      expect(within(dialog).getByLabelText(/Name/)).toHaveValue('Annual renewal');
    });
  });

  describe('deleting', () => {
    it('asks first, then deletes the deal and goes back to the Deals page', async () => {
      const { calls, user } = setup();
      await showDeal();

      await user.click(screen.getByRole('button', { name: 'Delete' }));
      const dialog = await screen.findByRole('alertdialog');
      expect(
        await within(dialog).findByText(
          'Delete Annual renewal? Its 2 activities will also be deleted.',
        ),
      ).toBeInTheDocument();
      expect(calls.some((call) => call.method === 'DELETE')).toBe(false);

      await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

      expect(await screen.findByText('Deal deleted')).toBeInTheDocument();
      expect(calls.find((call) => call.method === 'DELETE')!.path).toBe('/api/deals/3');
      await waitFor(() => expect(location()).toHaveTextContent(/^\/deals$/));
      expect(await screen.findByRole('heading', { level: 1, name: 'Deals' })).toBeInTheDocument();
      expect(await screen.findByText('Nothing here yet.')).toBeInTheDocument();
    });

    it('stays on the deal when the delete is cancelled', async () => {
      const { calls, user } = setup();
      await showDeal();
      await user.click(screen.getByRole('button', { name: 'Delete' }));
      const dialog = await screen.findByRole('alertdialog');
      await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
      await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
      expect(calls.some((call) => call.method === 'DELETE')).toBe(false);
      expect(location()).toHaveTextContent('/deals/3');
    });

    it('says why when the delete fails, and stays on the deal', async () => {
      const { user } = setup({
        routes: { 'DELETE /api/deals/3': () => failure(500, 'The server had a problem.') },
      });
      await showDeal();
      await user.click(screen.getByRole('button', { name: 'Delete' }));
      const dialog = await screen.findByRole('alertdialog');
      await user.click(await within(dialog).findByRole('button', { name: 'Delete' }));
      expect(await within(dialog).findByRole('alert')).toHaveTextContent(
        'The server had a problem.',
      );
      expect(screen.queryByText('Deal deleted')).not.toBeInTheDocument();
      await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
      await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
      expect(location()).toHaveTextContent('/deals/3');
    });
  });

  describe('when the deal is not there', () => {
    it("shows the server's message, and a way back to the Deals page", async () => {
      const { user } = setup({
        url: '/deals/99',
        routes: { 'GET /api/deals/99': () => failure(404, "That deal doesn't exist.") },
      });
      expect(await screen.findByRole('alert')).toHaveTextContent("That deal doesn't exist.");
      expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument();

      await user.click(screen.getByRole('link', { name: 'Deals' }));
      expect(location()).toHaveTextContent(/^\/deals$/);
      expect(await screen.findByRole('heading', { level: 1, name: 'Deals' })).toBeInTheDocument();
    });

    it('says it is loading while the deal comes in', async () => {
      let answer!: (detail: object) => void;
      setup({
        routes: { 'GET /api/deals/3': () => new Promise((resolve) => (answer = resolve)) },
      });
      expect(await screen.findByText('Loading the deal…')).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();

      answer({ ...renewal, timeline: [] });
      await showDeal();
      expect(screen.queryByText('Loading the deal…')).not.toBeInTheDocument();
    });
  });
});
