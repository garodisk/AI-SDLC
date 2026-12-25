import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { activity, deal } from '../../test/fixtures';
import { contact, dealsServer, organization, renderDealPages } from '../../test/dealPages';
import { failure, fakeApi, type Routes } from '../../test/render';

const deals = [
  deal({
    id: 1,
    name: 'Analytics rollout',
    contact_id: 5,
    contact_name: 'Maya Chen',
    stage: 'negotiation',
    value: 48500,
    close_date: '2027-03-12',
  }),
  deal({ id: 2, name: 'Data warehouse', stage: 'new', value: 9000, close_date: '2027-01-20' }),
  deal({
    id: 3,
    name: 'Renewal',
    stage: 'proposal',
    value: 22000,
    close_date: '2026-11-30',
    is_late: true,
  }),
  deal({
    id: 4,
    name: 'Onboarding suite',
    stage: 'qualified',
    value: 75000,
    close_date: '2026-12-31',
  }),
  deal({ id: 5, name: 'Support contract', stage: 'won', close_date: '2026-10-05' }),
  deal({ id: 6, name: 'Pilot', stage: 'lost', close_date: '2026-09-14' }),
];

const timelines = {
  2: [
    activity({ deal_id: 2, contact_id: null, description: 'Sent the quote' }),
    activity({ deal_id: 2, contact_id: null, description: 'Called about the quote' }),
  ],
};

function setup(url = '/deals', routes: Routes = {}) {
  const calls = fakeApi({
    ...dealsServer(deals, timelines),
    'GET /api/organizations': () => [
      organization({ id: 1 }),
      organization({ id: 2, name: 'Atlas Financial' }),
    ],
    'GET /api/contacts': () => [contact({ id: 5 })],
    ...routes,
  });
  renderDealPages(url);
  return { calls, user: userEvent.setup() };
}

/** The first column of each row of the table, in the order shown. */
const dealNames = () =>
  screen
    .getAllByRole('row')
    .slice(1)
    .map((row) => within(row).getAllByRole('cell')[0].textContent);
const location = () => screen.getByRole('status', { name: 'Location' });
const filterButton = (name: string) => screen.getByRole('button', { name });
const rowOf = (name: string) => screen.getByRole('cell', { name }).closest('tr')!;

async function showTable() {
  await screen.findByRole('table', { name: 'Deals' });
}

describe('DealsPage', () => {
  it('shows the open deals, soonest close date first', async () => {
    setup();
    await showTable();
    expect(dealNames()).toEqual([
      'Renewal',
      'Onboarding suite',
      'Data warehouse',
      'Analytics rollout',
    ]);
    expect(screen.getByRole('columnheader', { name: /Close date/ })).toHaveAttribute(
      'aria-sort',
      'ascending',
    );
  });

  it('shows each deal as the spec lists it', async () => {
    setup();
    await showTable();
    const row = rowOf('Analytics rollout');
    expect(within(row).getByText('Northwind Labs')).toBeInTheDocument();
    expect(within(row).getByText('Maya Chen')).toBeInTheDocument();
    expect(within(row).getByText('Negotiation')).toBeInTheDocument();
    expect(within(row).getByText('$48,500')).toBeInTheDocument();
    expect(within(row).getByText('75%')).toBeInTheDocument();
    expect(within(row).getByText('$36,375')).toBeInTheDocument();
    expect(within(row).getByText('12 Mar 2027')).toBeInTheDocument();
  });

  it('counts each filter, and Open is the chosen one to begin with', async () => {
    setup();
    await showTable();
    expect(filterButton('All 6')).toHaveAttribute('aria-pressed', 'false');
    expect(filterButton('Open 4')).toHaveAttribute('aria-pressed', 'true');
    expect(filterButton('Won 1')).toHaveAttribute('aria-pressed', 'false');
    expect(filterButton('Lost 1')).toHaveAttribute('aria-pressed', 'false');
  });

  it('filters to Won, Lost or All, and keeps the filter in the URL', async () => {
    const { user } = setup();
    await showTable();

    await user.click(filterButton('Won 1'));
    expect(dealNames()).toEqual(['Support contract']);
    expect(location()).toHaveTextContent('/deals?filter=won');
    expect(filterButton('Won 1')).toHaveAttribute('aria-pressed', 'true');
    expect(filterButton('Open 4')).toHaveAttribute('aria-pressed', 'false');

    await user.click(filterButton('Lost 1'));
    expect(dealNames()).toEqual(['Pilot']);
    expect(location()).toHaveTextContent('/deals?filter=lost');

    await user.click(filterButton('All 6'));
    expect(dealNames()).toHaveLength(6);
    expect(location()).toHaveTextContent('/deals?filter=all');

    await user.click(filterButton('Open 4'));
    expect(dealNames()).toHaveLength(4);
    expect(location()).toHaveTextContent(/^\/deals$/);
  });

  it('opens with the filter that is in the URL', async () => {
    setup('/deals?filter=lost');
    await showTable();
    expect(dealNames()).toEqual(['Pilot']);
    expect(filterButton('Lost 1')).toHaveAttribute('aria-pressed', 'true');
  });

  it('searches the stage and the close date as they are shown', async () => {
    const { user } = setup();
    await showTable();
    const search = screen.getByRole('searchbox');

    await user.type(search, 'negotiation');
    expect(dealNames()).toEqual(['Analytics rollout']);

    await user.clear(search);
    await user.type(search, '12 Mar 2027');
    expect(dealNames()).toEqual(['Analytics rollout']);

    await user.clear(search);
    await user.type(search, 'dec 2026');
    expect(dealNames()).toEqual(['Onboarding suite']);
  });

  it("searches the deal's name, organization and main contact too", async () => {
    const { user } = setup();
    await showTable();
    const search = screen.getByRole('searchbox');

    await user.type(search, 'warehouse');
    expect(dealNames()).toEqual(['Data warehouse']);
    await user.clear(search);
    await user.type(search, 'maya');
    expect(dealNames()).toEqual(['Analytics rollout']);
  });

  it('searches within the chosen filter', async () => {
    const { user } = setup();
    await showTable();
    await user.type(screen.getByRole('searchbox'), 'support');
    expect(screen.getByText('No matches for “support”')).toBeInTheDocument();

    await user.click(filterButton('All 6'));
    expect(dealNames()).toEqual(['Support contract']);
  });

  it('sorts the stages in pipeline order, not alphabetically', async () => {
    const { user } = setup();
    await showTable();

    await user.click(screen.getByRole('button', { name: 'Stage' }));
    expect(dealNames()).toEqual([
      'Data warehouse',
      'Onboarding suite',
      'Renewal',
      'Analytics rollout',
    ]);

    await user.click(screen.getByRole('button', { name: 'Stage' }));
    expect(dealNames()).toEqual([
      'Analytics rollout',
      'Renewal',
      'Onboarding suite',
      'Data warehouse',
    ]);
  });

  it('sorts the close dates as dates, and reverses on a second click', async () => {
    const { user } = setup();
    await showTable();

    await user.click(screen.getByRole('button', { name: 'Close date' }));
    expect(dealNames()).toEqual([
      'Analytics rollout',
      'Data warehouse',
      'Onboarding suite',
      'Renewal',
    ]);
    expect(screen.getByRole('columnheader', { name: /Close date/ })).toHaveAttribute(
      'aria-sort',
      'descending',
    );
  });

  it('sorts the values as numbers', async () => {
    const { user } = setup();
    await showTable();
    await user.click(screen.getByRole('button', { name: /Value/ }));
    expect(dealNames()).toEqual([
      'Data warehouse',
      'Renewal',
      'Analytics rollout',
      'Onboarding suite',
    ]);
  });

  it('tags a late deal next to its close date, and only that one', async () => {
    setup();
    await showTable();
    expect(within(rowOf('Renewal')).getByText('Late')).toBeInTheDocument();
    expect(within(rowOf('Renewal')).getByText('30 Nov 2026')).toBeInTheDocument();
    expect(screen.getAllByText('Late')).toHaveLength(1);
  });

  it("opens a deal's page from its row", async () => {
    const { user } = setup();
    await showTable();
    await user.click(within(rowOf('Data warehouse')).getByText('Northwind Labs'));
    expect(location()).toHaveTextContent('/deals/2');
    expect(
      await screen.findByRole('heading', { level: 1, name: /Data warehouse/ }),
    ).toBeInTheDocument();
  });

  it("opens a deal's page from its name", async () => {
    const { user } = setup();
    await showTable();
    await user.click(screen.getByRole('link', { name: 'Renewal' }));
    expect(location()).toHaveTextContent('/deals/3');
    expect(await screen.findByRole('heading', { level: 1, name: /Renewal/ })).toBeInTheDocument();
  });

  it('adds a deal from a dialog, and highlights its new row', async () => {
    const { calls, user } = setup();
    await showTable();

    await user.click(screen.getByRole('button', { name: 'New deal' }));
    const dialog = await screen.findByRole('dialog', { name: 'New deal' });
    await user.type(within(dialog).getByLabelText(/Name/), 'Fresh pilot');
    await user.click(within(dialog).getByRole('combobox', { name: 'Organization' }));
    await user.click(await screen.findByRole('option', { name: 'Northwind Labs' }));
    await user.type(within(dialog).getByLabelText(/Value/), '12000');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('Deal saved')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    const sent = calls.find((call) => call.method === 'POST')!.body;
    expect(sent).toMatchObject({
      name: 'Fresh pilot',
      organization_id: 1,
      stage: 'new',
      value: 12000,
    });
    expect(await screen.findByRole('cell', { name: 'Fresh pilot' })).toBeInTheDocument();
    expect(rowOf('Fresh pilot')).toHaveClass('highlight');
    expect(filterButton('Open 5')).toBeInTheDocument();
    expect(location()).toHaveTextContent(/^\/deals$/);
  });

  it('does not add a deal that is not filled in, and says what is missing', async () => {
    const { calls, user } = setup();
    await showTable();
    await user.click(screen.getByRole('button', { name: 'New deal' }));
    const dialog = await screen.findByRole('dialog', { name: 'New deal' });
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(await within(dialog).findByText('Enter a name.')).toBeInTheDocument();
    expect(within(dialog).getByText('Choose an organization.')).toBeInTheDocument();
    expect(calls.some((call) => call.method === 'POST')).toBe(false);
  });

  it('closes the new deal dialog on Cancel, adding nothing', async () => {
    const { calls, user } = setup();
    await showTable();
    await user.click(screen.getByRole('button', { name: 'New deal' }));
    await user.click(await screen.findByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(calls.some((call) => call.method === 'POST')).toBe(false);
    expect(dealNames()).toHaveLength(4);
  });

  it('edits a deal from its row, and does not highlight it', async () => {
    const { calls, user } = setup();
    await showTable();

    await user.click(screen.getByRole('button', { name: 'Edit Data warehouse' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit deal' });
    expect(within(dialog).getByLabelText(/Name/)).toHaveValue('Data warehouse');
    await user.clear(within(dialog).getByLabelText(/Value/));
    await user.type(within(dialog).getByLabelText(/Value/), '30000');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('Deal saved')).toBeInTheDocument();
    expect(await within(rowOf('Data warehouse')).findByText('$30,000')).toBeInTheDocument();
    const put = calls.find((call) => call.method === 'PUT')!;
    expect(put.path).toBe('/api/deals/2');
    expect(put.body).toMatchObject({ name: 'Data warehouse', value: 30000, stage: 'new' });
    expect(rowOf('Data warehouse')).not.toHaveClass('highlight');
    expect(location()).toHaveTextContent(/^\/deals$/);
  });

  it("shows the server's message when a save is refused, and keeps the dialog open", async () => {
    const { user } = setup('/deals', {
      'PUT /api/deals/2': () => failure(422, 'That close date is not allowed.'),
    });
    await showTable();
    await user.click(screen.getByRole('button', { name: 'Edit Data warehouse' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit deal' });
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(await within(dialog).findByText('That close date is not allowed.')).toBeInTheDocument();
    expect(screen.queryByText('Deal saved')).not.toBeInTheDocument();
  });

  it('asks before deleting a deal, saying what goes with it', async () => {
    const { calls, user } = setup();
    await showTable();

    await user.click(screen.getByRole('button', { name: 'Delete Data warehouse' }));
    const dialog = await screen.findByRole('alertdialog');
    expect(
      await within(dialog).findByText(
        'Delete Data warehouse? Its 2 activities will also be deleted.',
      ),
    ).toBeInTheDocument();
    expect(calls.some((call) => call.method === 'DELETE')).toBe(false);

    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));
    expect(await screen.findByText('Deal deleted')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('cell', { name: 'Data warehouse' })).toBeNull());
    expect(calls.find((call) => call.method === 'DELETE')!.path).toBe('/api/deals/2');
    expect(filterButton('Open 3')).toBeInTheDocument();
    expect(filterButton('All 5')).toBeInTheDocument();
  });

  it('keeps the deal when the delete is cancelled', async () => {
    const { calls, user } = setup();
    await showTable();
    await user.click(screen.getByRole('button', { name: 'Delete Renewal' }));
    const dialog = await screen.findByRole('alertdialog');
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    expect(calls.some((call) => call.method === 'DELETE')).toBe(false);
    expect(dealNames()).toContain('Renewal');
  });

  it('says so when a delete fails, and keeps the deal', async () => {
    const { user } = setup('/deals', {
      'DELETE /api/deals/3': () => failure(500, 'The server had a problem.'),
    });
    await showTable();
    await user.click(screen.getByRole('button', { name: 'Delete Renewal' }));
    const dialog = await screen.findByRole('alertdialog');
    await user.click(await within(dialog).findByRole('button', { name: 'Delete' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('The server had a problem.');
    expect(screen.queryByText('Deal deleted')).not.toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    expect(dealNames()).toContain('Renewal');
  });

  it('says it is loading while the deals come in', async () => {
    let answer!: (deals: unknown) => void;
    setup('/deals', {
      'GET /api/deals?filter=all': () => new Promise((resolve) => (answer = resolve)),
    });
    expect(await screen.findByText('Loading deals…')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    answer(deals);
    await showTable();
    expect(screen.queryByText('Loading deals…')).not.toBeInTheDocument();
  });

  it("shows the server's message when the deals can't be loaded", async () => {
    setup('/deals', {
      'GET /api/deals?filter=all': () => failure(500, 'The server had a problem.'),
    });
    expect(await screen.findByRole('alert')).toHaveTextContent('The server had a problem.');
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'New deal' })).toBeInTheDocument();
  });

  it('says so when there are no deals', async () => {
    setup('/deals', { 'GET /api/deals?filter=all': () => [] });
    await showTable();
    expect(screen.getByText('Nothing here yet.')).toBeInTheDocument();
    expect(filterButton('All 0')).toBeInTheDocument();
  });
});
