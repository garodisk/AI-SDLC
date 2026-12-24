import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import type { Deal, Stage } from '../../api/deals';
import type { Board } from '../../api/pipeline';
import { isLate, isOpen, STAGES, USUAL_PROBABILITY } from '../../lib/stages';
import { deal } from '../../test/fixtures';
import { arrow, boardWithTotals, giveLayout, namesIn, pickUp } from '../../test/pipeline';
import { failure, fakeApi, renderWithApp, type Routes } from '../../test/render';
import { PipelinePage } from './PipelinePage';

const renewal = deal({
  id: 101,
  name: 'Northwind renewal',
  value: 20000,
  close_date: '2026-12-31',
});
const rollout = deal({
  id: 102,
  name: 'Contoso rollout',
  organization_name: 'Contoso',
  value: 10000,
  close_date: '2026-12-01',
  is_late: true,
});
const upgrade = deal({
  id: 103,
  name: 'Atlas upgrade',
  organization_name: 'Atlas Financial',
  stage: 'qualified',
  value: 40000,
  close_date: '2027-02-15',
});
const signed = deal({
  id: 104,
  name: 'Signed contract',
  stage: 'won',
  value: 8000,
  close_date: '2026-12-10',
});
const DEALS = [renewal, rollout, upgrade, signed];

beforeEach(() => {
  vi.setSystemTime(new Date(2026, 11, 23));
  giveLayout();
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

interface Placement {
  stage: Stage;
  index: number;
}

const TODAY = '2026-12-23';

/** `deals` with one placed in `stage` at `index`, with the stage rules applied, as the server does. */
function placed(deals: Deal[], id: number, { stage, index }: Placement): Deal[] {
  const original = deals.find((candidate) => candidate.id === id)!;
  const probability = USUAL_PROBABILITY[stage];
  const closeDate = isOpen(stage) ? original.close_date : TODAY;
  const moved = {
    ...original,
    stage,
    probability,
    expected_revenue: (original.value * probability) / 100,
    close_date: closeDate,
    is_late: isLate(stage, closeDate, TODAY),
  };
  const others = deals.filter((candidate) => candidate.id !== id);
  const next = others.filter((candidate) => candidate.stage === stage)[index];
  const at = next ? others.indexOf(next) : others.length;
  return [...others.slice(0, at), moved, ...others.slice(at)];
}

/**
 * The API with `initial` on the board, where moves are kept. `routes` replace any of it,
 * and moves answer only once `gate` has opened.
 */
function serve(
  initial: Deal[] = DEALS,
  routes: Routes = {},
  gate: Promise<unknown> = Promise.resolve(),
) {
  let deals = initial;
  const moves = Object.fromEntries(
    initial.map(({ id }) => [
      `POST /api/deals/${id}/move`,
      async (body: unknown) => {
        deals = placed(deals, id, body as Placement);
        await gate;
        return boardWithTotals(deals);
      },
    ]),
  );
  return fakeApi({
    'GET /api/pipeline': () => boardWithTotals(deals),
    'GET /api/organizations': () => [],
    'GET /api/contacts': () => [],
    ...moves,
    ...routes,
  });
}

/** A request that stays unanswered until `release` is called. */
function held<T>() {
  let release!: (answer: T) => void;
  const answer = new Promise<T>((resolve) => (release = resolve));
  return { answer, release };
}

const region = (stage: Stage) => screen.getByRole('region', { name: STAGES[stage].label });
const column = (stage: Stage) => within(region(stage));
const figure = (testId: string) => screen.getByTestId(testId).textContent;
const movesSent = (calls: ReturnType<typeof serve>) =>
  calls.filter((call) => call.method === 'POST').map((call) => [call.path, call.body]);

async function renderLoaded(initial: Deal[] = DEALS, routes: Routes = {}, gate?: Promise<unknown>) {
  const calls = serve(initial, routes, gate);
  renderWithApp(<PipelinePage />);
  await screen.findByRole('button', { name: /^Northwind renewal,/ });
  return { calls, user: userEvent.setup() };
}

async function chooseFromMenu(
  user: ReturnType<typeof userEvent.setup>,
  name: string,
  item: string,
) {
  await user.click(screen.getByRole('button', { name: `Actions for ${name}` }));
  await user.click(await screen.findByRole('menuitem', { name: item }));
}

describe('PipelinePage', () => {
  describe('loading', () => {
    it('says it is loading, with the title, search and New deal already there', async () => {
      const board = held<Board>();
      serve(DEALS, { 'GET /api/pipeline': () => board.answer });
      renderWithApp(<PipelinePage />);

      expect(screen.getByText('Loading the pipeline…')).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: 'Pipeline' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'New deal' })).toBeInTheDocument();
      expect(screen.queryByTestId('open-value')).not.toBeInTheDocument();

      board.release(boardWithTotals(DEALS));
      expect(await screen.findByRole('button', { name: /^Atlas upgrade,/ })).toBeInTheDocument();
      expect(screen.queryByText('Loading the pipeline…')).not.toBeInTheDocument();
    });

    it("shows the server's message when the board can't be loaded", async () => {
      serve(DEALS, { 'GET /api/pipeline': () => failure(500, 'The server had a problem.') });
      renderWithApp(<PipelinePage />);

      expect(await screen.findByRole('alert')).toHaveTextContent('The server had a problem.');
      expect(screen.queryByRole('region', { name: 'New' })).not.toBeInTheDocument();
      expect(screen.getByRole('heading', { name: 'Pipeline' })).toBeInTheDocument();
    });
  });

  describe('the board', () => {
    it('puts each deal in the column of its stage', async () => {
      await renderLoaded();
      expect(namesIn('new')).toEqual(['Northwind renewal', 'Contoso rollout']);
      expect(namesIn('qualified')).toEqual(['Atlas upgrade']);
      expect(namesIn('proposal')).toEqual([]);
      expect(namesIn('won')).toEqual(['Signed contract']);
    });

    it('totals each column, and shows the headline figures of the band', async () => {
      await renderLoaded();
      expect(figure('column-value-new')).toBe('$30,000');
      expect(figure('column-expected-new')).toBe('$3,000');
      expect(figure('column-value-qualified')).toBe('$40,000');
      expect(figure('column-expected-qualified')).toBe('$10,000');
      expect(figure('column-value-proposal')).toBe('$0');
      expect(figure('column-value-won')).toBe('$8,000');
      expect(column('won').getByText('All time')).toBeInTheDocument();

      expect(figure('open-value')).toBe('$70,000');
      expect(screen.getByText('3 open deals')).toBeInTheDocument();
      expect(figure('expected-revenue')).toBe('$13,000');
      expect(figure('late-count')).toBe('1');
      expect(figure('won-this-month')).toBe('$8,000');
    });

    it('tags the late deals, and no others', async () => {
      await renderLoaded();
      expect(screen.getAllByText('Late')).toHaveLength(1);
      expect(
        within(screen.getByRole('button', { name: /^Contoso rollout,/ })).getByText('Late'),
      ).toBeInTheDocument();
    });

    it('invites a first deal in an empty column', async () => {
      await renderLoaded();
      expect(column('proposal').getByText(/No deals at this stage\./)).toBeInTheDocument();
      expect(column('proposal').getByRole('button', { name: 'Add a deal.' })).toBeInTheDocument();
    });

    it('shows an empty board, with zero figures, when there are no deals', async () => {
      serve([]);
      renderWithApp(<PipelinePage />);
      expect(await screen.findByTestId('open-value')).toHaveTextContent('$0');
      expect(screen.getByText('0 open deals')).toBeInTheDocument();
      expect(screen.getAllByText(/No deals at this stage\./)).toHaveLength(6);
    });
  });

  describe('searching', () => {
    it('shows only the cards that match, with a note, and brings the rest back when cleared', async () => {
      const { user } = await renderLoaded();
      const search = screen.getByRole('searchbox', { name: 'Search the board' });

      await user.type(search, 'contoso');
      expect(namesIn('new')).toEqual(['Contoso rollout']);
      expect(namesIn('qualified')).toEqual([]);
      expect(
        screen.getByText('Showing cards that match “contoso”. Clear the search to drag cards.'),
      ).toBeInTheDocument();
      expect(column('qualified').getByText('No matching deals.')).toBeInTheDocument();

      await user.clear(search);
      expect(namesIn('new')).toEqual(['Northwind renewal', 'Contoso rollout']);
      expect(namesIn('qualified')).toEqual(['Atlas upgrade']);
    });

    it('keeps the figures of the whole board while only some cards show', async () => {
      const { user } = await renderLoaded();
      await user.type(screen.getByRole('searchbox', { name: 'Search the board' }), 'atlas');
      expect(figure('column-value-new')).toBe('$30,000');
      expect(figure('open-value')).toBe('$70,000');
    });
  });

  describe('the deal form', () => {
    it('opens a new deal from the band, and closes on Cancel', async () => {
      const { user } = await renderLoaded();
      await user.click(screen.getByRole('button', { name: 'New deal' }));
      const dialog = await screen.findByRole('dialog', { name: 'New deal' });
      expect(within(dialog).getByLabelText(/Stage/)).toHaveValue('new');

      await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    });

    it('opens a new deal with the stage of the column whose + was pressed', async () => {
      const { user } = await renderLoaded();
      await user.click(screen.getByRole('button', { name: 'Add a deal in Negotiation' }));
      const dialog = await screen.findByRole('dialog', { name: 'New deal' });
      expect(within(dialog).getByLabelText(/Stage/)).toHaveValue('negotiation');
    });

    it('opens a new deal in the stage of an empty column from its Add a deal link', async () => {
      const { user } = await renderLoaded();
      await user.click(column('proposal').getByRole('button', { name: 'Add a deal.' }));
      const dialog = await screen.findByRole('dialog', { name: 'New deal' });
      expect(within(dialog).getByLabelText(/Stage/)).toHaveValue('proposal');
    });

    it('edits a deal from its menu, and the board shows the saved deal', async () => {
      let name = 'Northwind renewal';
      const calls = serve(DEALS, {
        'GET /api/pipeline': () =>
          boardWithTotals(DEALS.map((each) => (each.id === 101 ? { ...each, name } : each))),
        'GET /api/organizations': () => [
          {
            id: 1,
            name: 'Northwind Labs',
            website: null,
            industry: null,
            notes: null,
            contact_count: 0,
            open_deal_count: 1,
            open_value: 0,
            created_at: '',
            updated_at: '',
          },
        ],
        'PUT /api/deals/101': (body) => {
          name = (body as { name: string }).name;
          return { ...renewal, name, timeline: [] };
        },
      });
      renderWithApp(<PipelinePage />);
      await screen.findByRole('button', { name: /^Northwind renewal,/ });
      const user = userEvent.setup();

      await chooseFromMenu(user, 'Northwind renewal', 'Edit');
      const dialog = await screen.findByRole('dialog', { name: 'Edit deal' });
      const field = within(dialog).getByLabelText(/Name/);
      expect(field).toHaveValue('Northwind renewal');
      await user.clear(field);
      await user.type(field, 'Northwind expansion');
      await user.click(within(dialog).getByRole('button', { name: 'Save' }));

      expect(await screen.findByText('Deal saved')).toBeInTheDocument();
      expect(
        await screen.findByRole('button', { name: /^Northwind expansion,/ }),
      ).toBeInTheDocument();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(calls.find((call) => call.method === 'PUT')?.body).toMatchObject({
        name: 'Northwind expansion',
        stage: 'new',
        value: 20000,
      });
    });
  });

  describe('moving a deal from its menu', () => {
    it('shows the deal in its new column at once, with new totals, and sends the move', async () => {
      const answer = held<void>();
      const { calls, user } = await renderLoaded(DEALS, {}, answer.answer);

      await chooseFromMenu(user, 'Northwind renewal', 'Negotiation');

      expect(namesIn('negotiation')).toEqual(['Northwind renewal']);
      expect(namesIn('new')).toEqual(['Contoso rollout']);
      expect(figure('column-value-new')).toBe('$10,000');
      expect(figure('column-value-negotiation')).toBe('$20,000');
      expect(figure('column-expected-negotiation')).toBe('$15,000');
      expect(figure('expected-revenue')).toBe('$26,000');
      expect(movesSent(calls)).toEqual([
        ['/api/deals/101/move', { stage: 'negotiation', index: 0 }],
      ]);
      expect(screen.queryByText(/moved to Negotiation/)).not.toBeInTheDocument();

      answer.release();
      expect(await screen.findByText('Northwind renewal moved to Negotiation')).toBeInTheDocument();
      expect(namesIn('negotiation')).toEqual(['Northwind renewal']);
    });

    it('takes a late deal that is won out of the late count, and adds it to this month', async () => {
      const { calls, user } = await renderLoaded();

      await chooseFromMenu(user, 'Contoso rollout', 'Won');

      expect(await screen.findByText('Contoso rollout moved to Won')).toBeInTheDocument();
      expect(movesSent(calls)).toEqual([['/api/deals/102/move', { stage: 'won', index: 0 }]]);
      expect(namesIn('won')).toEqual(['Contoso rollout', 'Signed contract']);
      expect(screen.queryByText('Late')).not.toBeInTheDocument();
      expect(figure('late-count')).toBe('0');
      expect(figure('open-value')).toBe('$60,000');
      expect(figure('won-this-month')).toBe('$18,000');
    });

    it('puts the card back, and says why, when the move fails', async () => {
      const { calls, user } = await renderLoaded(DEALS, {
        'POST /api/deals/101/move': () => failure(422, 'That deal is locked.'),
      });

      await chooseFromMenu(user, 'Northwind renewal', 'Proposal');

      expect(
        await screen.findByText("Couldn't move Northwind renewal: That deal is locked."),
      ).toBeInTheDocument();
      expect(screen.queryByText(/moved to Proposal/)).not.toBeInTheDocument();
      await waitFor(() => expect(namesIn('new')).toEqual(['Northwind renewal', 'Contoso rollout']));
      expect(namesIn('proposal')).toEqual([]);
      expect(figure('column-value-new')).toBe('$30,000');
      // The board is fetched again, so it matches the server.
      await waitFor(() =>
        expect(
          calls.filter((call) => call.method === 'GET' && call.path === '/api/pipeline').length,
        ).toBeGreaterThan(1),
      );
    });

    it("says the server can't be reached when it is down", async () => {
      const { user } = await renderLoaded();
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => {
          throw new TypeError('Failed to fetch');
        }),
      );

      await chooseFromMenu(user, 'Northwind renewal', 'Lost');

      expect(
        await screen.findByText(
          "Couldn't move Northwind renewal: Can't reach Accountable's server. Check that it's running, then try again.",
        ),
      ).toBeInTheDocument();
    });
  });

  describe('moving a deal by keyboard', () => {
    it('saves the stage and place it is dropped at, and says where it moved', async () => {
      const { calls, user } = await renderLoaded();

      await pickUp(user, 'Northwind renewal');
      await arrow(user, 'ArrowRight');
      await waitFor(() =>
        expect(namesIn('qualified')).toEqual(['Northwind renewal', 'Atlas upgrade']),
      );
      await user.keyboard(' ');

      expect(await screen.findByText('Northwind renewal moved to Qualified')).toBeInTheDocument();
      expect(movesSent(calls)).toEqual([['/api/deals/101/move', { stage: 'qualified', index: 0 }]]);
      expect(namesIn('new')).toEqual(['Contoso rollout']);
      expect(namesIn('qualified')).toEqual(['Northwind renewal', 'Atlas upgrade']);
      expect(figure('column-value-qualified')).toBe('$60,000');
    });

    it('saves a new place in the same column without announcing a stage change', async () => {
      const { calls, user } = await renderLoaded();

      await pickUp(user, 'Northwind renewal');
      await arrow(user, 'ArrowDown');
      await user.keyboard(' ');

      await waitFor(() =>
        expect(movesSent(calls)).toEqual([['/api/deals/101/move', { stage: 'new', index: 1 }]]),
      );
      await waitFor(() => expect(namesIn('new')).toEqual(['Contoso rollout', 'Northwind renewal']));
      expect(screen.queryByText(/moved to/)).not.toBeInTheDocument();
    });

    it('sends nothing when the card is put back where it was', async () => {
      const { calls, user } = await renderLoaded();

      await pickUp(user, 'Northwind renewal');
      await user.keyboard(' ');

      expect(movesSent(calls)).toEqual([]);
      expect(namesIn('new')).toEqual(['Northwind renewal', 'Contoso rollout']);
    });

    it('puts the card back, and says why, when the drop cannot be saved', async () => {
      const { user } = await renderLoaded(DEALS, {
        'POST /api/deals/101/move': () => failure(500, 'The server had a problem.'),
      });

      await pickUp(user, 'Northwind renewal');
      await arrow(user, 'ArrowRight');
      await user.keyboard(' ');

      expect(
        await screen.findByText("Couldn't move Northwind renewal: The server had a problem."),
      ).toBeInTheDocument();
      await waitFor(() => expect(namesIn('new')).toEqual(['Northwind renewal', 'Contoso rollout']));
      expect(namesIn('qualified')).toEqual(['Atlas upgrade']);
    });
  });

  describe('deleting a deal', () => {
    const impact = { 'GET /api/deals/102/delete-impact': () => ({ activities: 2 }) };

    it('asks first, saying what else goes, and deletes it on confirming', async () => {
      let remaining = DEALS;
      const calls = serve(DEALS, {
        ...impact,
        'GET /api/pipeline': () => boardWithTotals(remaining),
        'DELETE /api/deals/102': () => {
          remaining = DEALS.filter((each) => each.id !== 102);
          return undefined;
        },
      });
      renderWithApp(<PipelinePage />);
      await screen.findByRole('button', { name: /^Contoso rollout,/ });
      const user = userEvent.setup();

      await chooseFromMenu(user, 'Contoso rollout', 'Delete');
      const dialog = await screen.findByRole('alertdialog');
      expect(
        await within(dialog).findByText(
          'Delete Contoso rollout? Its 2 activities will also be deleted.',
        ),
      ).toBeInTheDocument();
      expect(calls.some((call) => call.method === 'DELETE')).toBe(false);

      await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

      expect(await screen.findByText('Deal deleted')).toBeInTheDocument();
      expect(calls.filter((call) => call.method === 'DELETE').map((call) => call.path)).toEqual([
        '/api/deals/102',
      ]);
      await waitFor(() => expect(namesIn('new')).toEqual(['Northwind renewal']));
      expect(figure('late-count')).toBe('0');
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    });

    it('keeps the deal when the question is cancelled', async () => {
      const { calls, user } = await renderLoaded(DEALS, impact);

      await chooseFromMenu(user, 'Contoso rollout', 'Delete');
      const dialog = await screen.findByRole('alertdialog');
      await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));

      await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
      expect(calls.some((call) => call.method === 'DELETE')).toBe(false);
      expect(namesIn('new')).toEqual(['Northwind renewal', 'Contoso rollout']);
      expect(screen.queryByText('Deal deleted')).not.toBeInTheDocument();
    });

    it('says why, and keeps the deal, when deleting fails', async () => {
      const { user } = await renderLoaded(DEALS, {
        ...impact,
        'DELETE /api/deals/102': () => failure(500, 'The server had a problem.'),
      });

      await chooseFromMenu(user, 'Contoso rollout', 'Delete');
      const dialog = await screen.findByRole('alertdialog');
      await user.click(await within(dialog).findByRole('button', { name: 'Delete' }));

      expect(await within(dialog).findByRole('alert')).toHaveTextContent(
        'The server had a problem.',
      );
      expect(screen.queryByText('Deal deleted')).not.toBeInTheDocument();

      await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
      await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
      expect(namesIn('new')).toEqual(['Northwind renewal', 'Contoso rollout']);
    });
  });
});
