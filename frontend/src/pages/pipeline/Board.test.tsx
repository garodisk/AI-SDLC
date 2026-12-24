import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { Route, Routes } from 'react-router';
import { vi } from 'vitest';
import type { Board as BoardData } from '../../api/pipeline';
import { board, deal } from '../../test/fixtures';
import {
  arrow,
  cardNamed as card,
  dragTo,
  giveLayout,
  namesIn,
  nextFrame,
  pickUp,
  pressOn,
  release,
} from '../../test/pipeline';
import { renderWithApp } from '../../test/render';
import { Board } from './Board';

const alpha = deal({ name: 'Alpha', stage: 'new' });
const beta = deal({ name: 'Beta', stage: 'new', organization_name: 'Contoso' });

function renderBoard(
  shown: BoardData,
  { search = '', ...handlers }: Partial<Parameters<typeof Board>[0]> = {},
) {
  const props = {
    onDrop: vi.fn(),
    onAdd: vi.fn(),
    onMove: vi.fn(),
    onEdit: vi.fn(),
    onDelete: vi.fn(),
    ...handlers,
  };
  renderWithApp(<Board board={shown} search={search} {...props} />);
  return props;
}

/** Shows `first`, and `later` once Refresh is pressed, the way a refetch brings new data. */
function renderRefreshable(first: BoardData, later: BoardData) {
  const onDrop = vi.fn();
  function Refreshable() {
    const [shown, setShown] = useState(first);
    return (
      <>
        <button type="button" onClick={() => setShown(later)}>
          Refresh
        </button>
        <Board
          board={shown}
          search=""
          onDrop={onDrop}
          onAdd={vi.fn()}
          onMove={vi.fn()}
          onEdit={vi.fn()}
          onDelete={vi.fn()}
        />
      </>
    );
  }
  renderWithApp(<Refreshable />);
  return onDrop;
}

const refresh = () => fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
describe('Board', () => {
  beforeEach(giveLayout);
  afterEach(() => vi.restoreAllMocks());

  it('shows each deal in the column of its stage', () => {
    renderBoard(board([alpha, deal({ name: 'Gamma', stage: 'won' })]));
    expect(namesIn('new')).toEqual(['Alpha']);
    expect(namesIn('won')).toEqual(['Gamma']);
    expect(namesIn('proposal')).toEqual([]);
  });

  it('shows only the deals a search matches, and says when none do', () => {
    renderBoard(board([alpha, beta]), { search: ' contoso ' });
    expect(namesIn('new')).toEqual(['Beta']);
    expect(screen.getAllByText('No matching deals.').length).toBeGreaterThan(0);
  });

  describe('opening a deal', () => {
    const renderWithDealPage = () =>
      renderWithApp(
        <Routes>
          <Route
            path="/"
            element={
              <Board
                board={board([alpha])}
                search=""
                onDrop={vi.fn()}
                onAdd={vi.fn()}
                onMove={vi.fn()}
                onEdit={vi.fn()}
                onDelete={vi.fn()}
              />
            }
          />
          <Route path="/deals/:id" element={<p>The deal page</p>} />
        </Routes>,
      );

    it('happens on Enter', async () => {
      renderWithDealPage();
      card('Alpha').focus();
      await userEvent.setup().keyboard('{Enter}');
      expect(await screen.findByText('The deal page')).toBeInTheDocument();
    });

    it('happens on a click', async () => {
      renderWithDealPage();
      await userEvent.setup().click(card('Alpha'));
      expect(await screen.findByText('The deal page')).toBeInTheDocument();
    });

    it("doesn't happen when the card's menu is used", async () => {
      renderWithDealPage();
      const user = userEvent.setup();
      await user.click(screen.getByRole('button', { name: 'Actions for Alpha' }));
      expect(await screen.findByRole('menuitem', { name: 'Edit' })).toBeInTheDocument();
      expect(screen.queryByText('The deal page')).not.toBeInTheDocument();
    });
  });

  it('moves a deal to another stage from the menu on its card', async () => {
    const { onMove } = renderBoard(board([alpha]));
    const user = userEvent.setup();
    screen.getByRole('button', { name: 'Actions for Alpha' }).focus();
    await user.keyboard('{Enter}');
    (await screen.findByRole('menuitem', { name: 'Negotiation' })).focus();
    await user.keyboard('{Enter}');
    expect(onMove).toHaveBeenCalledWith(alpha, 'negotiation');
  });

  describe('moving a card by keyboard', () => {
    it('reports the stage and place where it is dropped', async () => {
      const { onDrop } = renderBoard(board([alpha, beta]));
      const user = userEvent.setup();
      await pickUp(user, 'Alpha');
      await user.keyboard('{ArrowRight}');
      await vi.waitFor(() => expect(namesIn('qualified')).toEqual(['Alpha']));
      await user.keyboard(' ');
      expect(onDrop).toHaveBeenCalledWith(alpha, 'qualified', 0);
    });

    it('says nothing when the card is dropped where it was', async () => {
      const { onDrop } = renderBoard(board([alpha, beta]));
      const user = userEvent.setup();
      await pickUp(user, 'Alpha');
      await user.keyboard(' ');
      expect(onDrop).not.toHaveBeenCalled();
      expect(namesIn('new')).toEqual(['Alpha', 'Beta']);
    });

    it('puts the card back on Escape', async () => {
      const { onDrop } = renderBoard(board([alpha, beta]));
      const user = userEvent.setup();
      await pickUp(user, 'Alpha');
      await user.keyboard('{ArrowRight}');
      await vi.waitFor(() => expect(namesIn('qualified')).toEqual(['Alpha']));
      await user.keyboard('{Escape}');
      expect(namesIn('new')).toEqual(['Alpha', 'Beta']);
      expect(onDrop).not.toHaveBeenCalled();
    });

    it('keeps a dropped card where it was put, until the board data changes', async () => {
      const dropped = { ...alpha, stage: 'qualified' as const };
      renderRefreshable(board([alpha, beta]), board([dropped, beta]));
      const user = userEvent.setup();
      await pickUp(user, 'Alpha');
      await user.keyboard('{ArrowRight}');
      await vi.waitFor(() => expect(namesIn('qualified')).toEqual(['Alpha']));
      await user.keyboard(' ');
      expect(namesIn('new')).toEqual(['Beta']);
      expect(namesIn('qualified')).toEqual(['Alpha']);

      refresh();
      expect(namesIn('new')).toEqual(['Beta']);
      expect(namesIn('qualified')).toEqual(['Alpha']);
    });

    it("follows the board data once it changes, even if that isn't where the card was dropped", async () => {
      const rolledBack = board([alpha, beta]);
      renderRefreshable(board([alpha, beta]), rolledBack);
      const user = userEvent.setup();
      await pickUp(user, 'Alpha');
      await user.keyboard('{ArrowRight}');
      await vi.waitFor(() => expect(namesIn('qualified')).toEqual(['Alpha']));
      await user.keyboard(' ');
      expect(namesIn('qualified')).toEqual(['Alpha']);

      refresh();
      expect(namesIn('new')).toEqual(['Alpha', 'Beta']);
      expect(namesIn('qualified')).toEqual([]);
    });

    it('keeps the gap open when the board refreshes while the card is held', async () => {
      const onDrop = renderRefreshable(board([alpha, beta]), board([alpha, beta]));
      const user = userEvent.setup();
      await pickUp(user, 'Alpha');
      await user.keyboard('{ArrowRight}');
      await vi.waitFor(() => expect(namesIn('qualified')).toEqual(['Alpha']));

      refresh();
      expect(namesIn('qualified')).toEqual(['Alpha']);
      await user.keyboard(' ');
      expect(onDrop).toHaveBeenCalledWith(alpha, 'qualified', 0);
    });
  });

  describe('moving a card within and between columns by keyboard', () => {
    const gamma = deal({ name: 'Gamma', stage: 'qualified' });
    const delta = deal({ name: 'Delta', stage: 'qualified' });

    it('moves it down in its own column', async () => {
      const { onDrop } = renderBoard(board([alpha, beta]));
      const user = userEvent.setup();
      await pickUp(user, 'Alpha');
      await arrow(user, 'ArrowDown');
      await user.keyboard(' ');
      expect(onDrop).toHaveBeenCalledExactlyOnceWith(alpha, 'new', 1);
      expect(namesIn('new')).toEqual(['Beta', 'Alpha']);
    });

    it('moves it up in its own column', async () => {
      const { onDrop } = renderBoard(board([alpha, beta]));
      const user = userEvent.setup();
      await pickUp(user, 'Beta');
      await arrow(user, 'ArrowUp');
      await user.keyboard(' ');
      expect(onDrop).toHaveBeenCalledExactlyOnceWith(beta, 'new', 0);
      expect(namesIn('new')).toEqual(['Beta', 'Alpha']);
    });

    it('moves it to the previous stage with the left arrow', async () => {
      const { onDrop } = renderBoard(board([alpha, gamma]));
      const user = userEvent.setup();
      await pickUp(user, 'Gamma');
      await arrow(user, 'ArrowLeft');
      await vi.waitFor(() => expect(namesIn('new')).toEqual(['Gamma', 'Alpha']));
      await user.keyboard(' ');
      expect(onDrop).toHaveBeenCalledExactlyOnceWith(gamma, 'new', 0);
      expect(namesIn('qualified')).toEqual([]);
    });

    it('is back where it was when moved over and back again', async () => {
      const { onDrop } = renderBoard(board([alpha, beta]));
      const user = userEvent.setup();
      await pickUp(user, 'Alpha');
      await arrow(user, 'ArrowRight');
      await vi.waitFor(() => expect(namesIn('qualified')).toEqual(['Alpha']));
      await arrow(user, 'ArrowLeft');
      await vi.waitFor(() => expect(namesIn('new')).toEqual(['Alpha', 'Beta']));
      await user.keyboard(' ');
      expect(onDrop).not.toHaveBeenCalled();
    });

    it('lands at the height it was held at in a column that has cards', async () => {
      const { onDrop } = renderBoard(board([alpha, beta, gamma, delta]));
      const user = userEvent.setup();
      await pickUp(user, 'Beta');
      await arrow(user, 'ArrowRight');
      await vi.waitFor(() => expect(namesIn('qualified')).toHaveLength(3));
      await user.keyboard(' ');
      expect(onDrop).toHaveBeenCalledExactlyOnceWith(beta, 'qualified', 1);
      expect(namesIn('new')).toEqual(['Alpha']);
      expect(namesIn('qualified')).toEqual(['Gamma', 'Beta', 'Delta']);
    });

    it('moves it across several stages, one arrow at a time', async () => {
      const { onDrop } = renderBoard(board([alpha]));
      const user = userEvent.setup();
      await pickUp(user, 'Alpha');
      for (const stage of ['qualified', 'proposal', 'negotiation', 'won', 'lost'] as const) {
        await arrow(user, 'ArrowRight');
        await vi.waitFor(() => expect(namesIn(stage)).toEqual(['Alpha']));
      }
      await user.keyboard(' ');
      expect(onDrop).toHaveBeenCalledExactlyOnceWith(alpha, 'lost', 0);
    });

    it("doesn't go left of the first stage or right of the last", async () => {
      const { onDrop } = renderBoard(board([alpha, deal({ name: 'Omega', stage: 'lost' })]));
      const user = userEvent.setup();
      await pickUp(user, 'Alpha');
      await arrow(user, 'ArrowLeft');
      await user.keyboard(' ');
      await pickUp(user, 'Omega');
      await arrow(user, 'ArrowRight');
      await user.keyboard(' ');
      expect(onDrop).not.toHaveBeenCalled();
      expect(namesIn('new')).toEqual(['Alpha']);
      expect(namesIn('lost')).toEqual(['Omega']);
    });

    it('lifts a late card with its Late tag', async () => {
      renderBoard(board([deal({ name: 'Overdue', is_late: true, value: 7000 })]));
      await pickUp(userEvent.setup(), 'Overdue');
      const lifted = (await screen.findAllByRole('heading', { name: 'Overdue' })).filter(
        (heading) => !heading.closest('section.col'),
      );
      expect(lifted).toHaveLength(1);
      expect(within(lifted[0].closest('article')!).getByText('Late')).toBeInTheDocument();
    });
  });

  describe('moving a card with the pointer', () => {
    const gamma = deal({ name: 'Gamma', stage: 'qualified' });

    // The layout: columns 300 apart from the left, the cards in each 100 apart from y = 100.
    async function lift(name: string, x: number, y: number) {
      pressOn(name, x, y);
      dragTo(x + 10, y);
      await nextFrame();
    }

    it('drops a card in another column, below the cards that are there', async () => {
      const { onDrop } = renderBoard(board([alpha, beta, gamma]));
      await lift('Alpha', 10, 120);

      dragTo(320, 260);
      await vi.waitFor(() => expect(namesIn('qualified')).toEqual(['Gamma', 'Alpha']));
      await nextFrame();
      release(320, 260);

      expect(onDrop).toHaveBeenCalledExactlyOnceWith(alpha, 'qualified', 1);
      expect(namesIn('new')).toEqual(['Beta']);
    });

    it('drops a card in an empty column', async () => {
      const { onDrop } = renderBoard(board([alpha, beta]));
      await lift('Alpha', 10, 120);

      dragTo(620, 300);
      await vi.waitFor(() => expect(namesIn('proposal')).toEqual(['Alpha']));
      await nextFrame();
      release(620, 300);

      expect(onDrop).toHaveBeenCalledExactlyOnceWith(alpha, 'proposal', 0);
    });

    it('drops a card at another place in its own column', async () => {
      const { onDrop } = renderBoard(board([alpha, beta]));
      await lift('Alpha', 10, 120);

      dragTo(10, 230);
      await nextFrame();
      release(10, 230);

      expect(onDrop).toHaveBeenCalledExactlyOnceWith(alpha, 'new', 1);
      expect(namesIn('new')).toEqual(['Beta', 'Alpha']);
    });

    it('sends nothing for a card dropped where it was picked up', async () => {
      const { onDrop } = renderBoard(board([alpha, beta]));
      await lift('Alpha', 10, 120);
      release(20, 120);
      expect(onDrop).not.toHaveBeenCalled();
      expect(namesIn('new')).toEqual(['Alpha', 'Beta']);
    });

    it('drops a card in the column the pointer is over, even if it only just arrived there', async () => {
      const { onDrop } = renderBoard(board([alpha, beta, gamma]));
      await lift('Alpha', 10, 120);

      dragTo(320, 150);
      dragTo(620, 150);
      release(620, 150);

      expect(onDrop).toHaveBeenCalledExactlyOnceWith(alpha, 'proposal', 0);
      expect(namesIn('proposal')).toEqual(['Alpha']);
      expect(namesIn('qualified')).toEqual(['Gamma']);
    });

    it('drops a card onto a card of a column the pointer has only just reached', async () => {
      const delta = deal({ name: 'Delta', stage: 'proposal' });
      const { onDrop } = renderBoard(board([alpha, gamma, delta]));
      await lift('Alpha', 10, 120);

      dragTo(320, 150);
      dragTo(620, 150);
      release(620, 150);

      expect(onDrop).toHaveBeenCalledExactlyOnceWith(alpha, 'proposal', 0);
      expect(namesIn('proposal')).toEqual(['Alpha', 'Delta']);
    });

    it('stays in the column it has just entered when the pointer goes straight off the board', async () => {
      const { onDrop } = renderBoard(board([alpha, gamma]));
      await lift('Alpha', 10, 120);

      dragTo(320, 150);
      dragTo(3000, 3000);
      release(3000, 3000);

      expect(onDrop).toHaveBeenCalledExactlyOnceWith(alpha, 'qualified', 0);
    });

    it('keeps the last place while the pointer is away from every column', async () => {
      const { onDrop } = renderBoard(board([alpha, beta, gamma]));
      await lift('Alpha', 10, 120);

      dragTo(320, 260);
      await vi.waitFor(() => expect(namesIn('qualified')).toEqual(['Gamma', 'Alpha']));
      await nextFrame();
      dragTo(3000, 3000);
      await nextFrame();
      release(3000, 3000);

      expect(onDrop).toHaveBeenCalledExactlyOnceWith(alpha, 'qualified', 1);
    });
  });

  describe('a card dropped over no column', () => {
    // Without the fake layout, jsdom gives everything no size, so nothing is under the card.
    beforeEach(() => vi.restoreAllMocks());

    it('is put back, and nothing is sent', async () => {
      const { onDrop } = renderBoard(board([alpha, beta]));
      const user = userEvent.setup();
      await pickUp(user, 'Alpha');
      await user.keyboard(' ');

      expect(await screen.findByText('Alpha was put back.')).toBeInTheDocument();
      expect(onDrop).not.toHaveBeenCalled();
      expect(namesIn('new')).toEqual(['Alpha', 'Beta']);
    });
  });

  describe('what a screen reader is told', () => {
    const gamma = deal({ name: 'Gamma', stage: 'qualified' });

    it('describes how to move a card', () => {
      renderBoard(board([alpha]));
      expect(card('Alpha')).toHaveAccessibleDescription(
        'To move a deal, press Space, then use the arrow keys, and press Space again to drop it. Press Enter to open it.',
      );
    });

    it('announces the column and position the card is over as it moves, and where it is dropped', async () => {
      renderBoard(board([alpha, beta, gamma]));
      const user = userEvent.setup();
      await pickUp(user, 'Alpha');
      expect(await screen.findByText('Alpha is over New, position 1 of 2.')).toBeInTheDocument();

      await arrow(user, 'ArrowRight');
      expect(
        await screen.findByText('Alpha is over Qualified, position 1 of 2.'),
      ).toBeInTheDocument();

      await user.keyboard(' ');
      expect(
        await screen.findByText('Alpha dropped in Qualified, position 1 of 2.'),
      ).toBeInTheDocument();
    });

    it('announces a move within the column', async () => {
      renderBoard(board([alpha, beta]));
      const user = userEvent.setup();
      await pickUp(user, 'Alpha');
      await arrow(user, 'ArrowDown');
      expect(await screen.findByText('Alpha is over New, position 2 of 2.')).toBeInTheDocument();
    });

    it('announces a cancel', async () => {
      renderBoard(board([alpha]));
      const user = userEvent.setup();
      await pickUp(user, 'Alpha');
      await user.keyboard('{Escape}');
      expect(
        await screen.findByText("Moving Alpha was cancelled. It's back where it was."),
      ).toBeInTheDocument();
    });
  });

  describe('while searching', () => {
    it("doesn't let a card be picked up", async () => {
      const { onDrop } = renderBoard(board([alpha, beta]), { search: 'a' });
      const user = userEvent.setup();
      await pickUp(user, 'Alpha');
      await arrow(user, 'ArrowRight');
      await user.keyboard(' ');
      expect(screen.queryByText(/Picked up Alpha/)).not.toBeInTheDocument();
      expect(onDrop).not.toHaveBeenCalled();
      expect(namesIn('new')).toEqual(['Alpha', 'Beta']);
    });

    it('matches the deal, organization and contact names, whatever the case', () => {
      const withContact = deal({ name: 'Third', contact_id: 9, contact_name: 'Maya Chen' });
      renderBoard(board([alpha, beta, withContact]), { search: 'MAYA' });
      expect(namesIn('new')).toEqual(['Third']);
    });

    it('shows every deal again once the search is cleared', () => {
      function Searching() {
        const [search, setSearch] = useState('contoso');
        return (
          <>
            <button type="button" onClick={() => setSearch('')}>
              Clear
            </button>
            <Board
              board={board([alpha, beta])}
              search={search}
              onDrop={vi.fn()}
              onAdd={vi.fn()}
              onMove={vi.fn()}
              onEdit={vi.fn()}
              onDelete={vi.fn()}
            />
          </>
        );
      }
      renderWithApp(<Searching />);
      expect(namesIn('new')).toEqual(['Beta']);
      fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
      expect(namesIn('new')).toEqual(['Alpha', 'Beta']);
    });
  });

  it('asks to add a deal from the + button of a stage', async () => {
    const { onAdd } = renderBoard(board([]));
    await userEvent.setup().click(screen.getByRole('button', { name: 'Add a deal in Proposal' }));
    expect(onAdd).toHaveBeenCalledExactlyOnceWith('proposal');
  });

  it('asks to edit and to delete the deal of a card from its menu', async () => {
    const { onEdit, onDelete } = renderBoard(board([alpha, beta]));
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Actions for Beta' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Edit' }));
    expect(onEdit).toHaveBeenCalledExactlyOnceWith(beta);

    await user.click(screen.getByRole('button', { name: 'Actions for Alpha' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Delete' }));
    expect(onDelete).toHaveBeenCalledExactlyOnceWith(alpha);
  });
});
