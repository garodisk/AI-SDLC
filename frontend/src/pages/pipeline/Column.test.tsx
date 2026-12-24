import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import type { Deal } from '../../api/deals';
import { deal } from '../../test/fixtures';
import { boardWithTotals } from '../../test/pipeline';
import { renderWithApp } from '../../test/render';
import { Column } from './Column';

const handlers = () => ({
  onAdd: vi.fn(),
  onMove: vi.fn(),
  onEdit: vi.fn(),
  onDelete: vi.fn(),
});

/** Draws the column of `stage` the way the board would, with the totals the server gives. */
function renderColumn(
  stage: Deal['stage'],
  deals: Deal[],
  { dragDisabled = false, shown = deals }: { dragDisabled?: boolean; shown?: Deal[] } = {},
) {
  const figures = boardWithTotals(deals).columns.find((column) => column.stage === stage)!;
  const props = handlers();
  renderWithApp(<Column figures={figures} deals={shown} dragDisabled={dragDisabled} {...props} />);
  return { ...props, user: userEvent.setup() };
}

const region = (name: string) => screen.getByRole('region', { name });

describe('Column', () => {
  it('names its stage and counts its deals', () => {
    renderColumn('qualified', [
      deal({ stage: 'qualified', name: 'Alpha' }),
      deal({ stage: 'qualified', name: 'Beta' }),
    ]);
    expect(within(region('Qualified')).getByRole('heading', { name: 'Qualified' })).toBeVisible();
    expect(screen.getByLabelText('2 deals')).toHaveTextContent('2');
  });

  it('shows the value and the expected revenue of an open stage', () => {
    renderColumn('proposal', [
      deal({ stage: 'proposal', value: 40000 }),
      deal({ stage: 'proposal', value: 10000, probability: 20 }),
    ]);
    expect(screen.getByTestId('column-value-proposal')).toHaveTextContent('$50,000');
    expect(screen.getByTestId('column-expected-proposal')).toHaveTextContent('$22,000');
    expect(screen.queryByText('All time')).not.toBeInTheDocument();
  });

  it.each(['won', 'lost'] as const)(
    'shows the value of %s with "All time", and no expected revenue',
    (stage) => {
      renderColumn(stage, [deal({ stage, value: 12500 }), deal({ stage, value: 500 })]);
      expect(screen.getByTestId(`column-value-${stage}`)).toHaveTextContent('$13,000');
      expect(screen.getByText('All time')).toBeInTheDocument();
      expect(screen.queryByText(/Expected/)).not.toBeInTheDocument();
    },
  );

  it('has a card for each deal, with its own menu', () => {
    renderColumn('new', [deal({ name: 'Alpha' }), deal({ name: 'Beta' })]);
    expect(screen.getByRole('button', { name: /^Alpha,/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Beta,/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Actions for Alpha' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Actions for Beta' })).toBeInTheDocument();
  });

  it('marks a late card as late', () => {
    renderColumn('new', [deal({ name: 'Overdue', is_late: true }), deal({ name: 'On time' })]);
    const late = screen.getByRole('button', { name: /^Overdue,/ });
    expect(within(late).getByText('Late')).toBeInTheDocument();
    expect(
      within(screen.getByRole('button', { name: /^On time,/ })).queryByText('Late'),
    ).not.toBeInTheDocument();
  });

  it('asks to add a deal in its own stage from the + button', async () => {
    const { user, onAdd } = renderColumn('negotiation', [deal({ stage: 'negotiation' })]);
    await user.click(screen.getByRole('button', { name: 'Add a deal in Negotiation' }));
    expect(onAdd).toHaveBeenCalledExactlyOnceWith('negotiation');
  });

  describe('card menu', () => {
    const alpha = deal({ name: 'Alpha', stage: 'new' });
    const beta = deal({ name: 'Beta', stage: 'new' });

    async function chooseFor(name: string, item: string) {
      const user = userEvent.setup();
      await user.click(screen.getByRole('button', { name: `Actions for ${name}` }));
      await user.click(await screen.findByRole('menuitem', { name: item }));
    }

    it('moves the deal of that card', async () => {
      const { onMove } = renderColumn('new', [alpha, beta]);
      await chooseFor('Beta', 'Proposal');
      expect(onMove).toHaveBeenCalledExactlyOnceWith(beta, 'proposal');
    });

    it('edits the deal of that card', async () => {
      const { onEdit } = renderColumn('new', [alpha, beta]);
      await chooseFor('Alpha', 'Edit');
      expect(onEdit).toHaveBeenCalledExactlyOnceWith(alpha);
    });

    it('deletes the deal of that card', async () => {
      const { onDelete } = renderColumn('new', [alpha, beta]);
      await chooseFor('Beta', 'Delete');
      expect(onDelete).toHaveBeenCalledExactlyOnceWith(beta);
    });
  });

  describe('with no deals', () => {
    it('says so, and offers to add one in this stage', async () => {
      const { user, onAdd } = renderColumn('qualified', []);
      expect(screen.getByText(/No deals at this stage\./)).toBeInTheDocument();
      expect(screen.getByLabelText('0 deals')).toHaveTextContent('0');
      expect(screen.getByTestId('column-value-qualified')).toHaveTextContent('$0');
      await user.click(screen.getByRole('button', { name: 'Add a deal.' }));
      expect(onAdd).toHaveBeenCalledExactlyOnceWith('qualified');
    });

    it('says no deal matches while searching, with no offer to add one', () => {
      renderColumn('qualified', [deal({ stage: 'qualified', name: 'Hidden' })], {
        dragDisabled: true,
        shown: [],
      });
      expect(screen.getByText('No matching deals.')).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Add a deal.' })).not.toBeInTheDocument();
    });

    it('is not said of a column that has deals', () => {
      renderColumn('new', [deal({ name: 'Alpha' })]);
      expect(screen.queryByText(/No deals at this stage/)).not.toBeInTheDocument();
      expect(screen.queryByText('No matching deals.')).not.toBeInTheDocument();
    });
  });
});
