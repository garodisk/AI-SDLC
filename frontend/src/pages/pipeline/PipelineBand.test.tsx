import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { vi } from 'vitest';
import type { Board } from '../../api/pipeline';
import { board, deal } from '../../test/fixtures';
import { boardWithTotals } from '../../test/pipeline';
import { renderWithApp } from '../../test/render';
import { PipelineBand } from './PipelineBand';

const figures: Board = boardWithTotals([
  deal({ stage: 'new', value: 20000 }),
  deal({ stage: 'qualified', value: 30000, is_late: true }),
  deal({ stage: 'won', value: 8000, close_date: '2026-12-10' }),
  deal({ stage: 'won', value: 2400, close_date: '2026-12-02' }),
  deal({ stage: 'won', value: 99000, close_date: '2026-11-30' }),
]);

function renderBand(shown?: Board, search = '') {
  const onNew = vi.fn();
  const onSearch = vi.fn();
  renderWithApp(<PipelineBand board={shown} search={search} onSearch={onSearch} onNew={onNew} />);
  return { onNew, onSearch };
}

describe('PipelineBand', () => {
  it('shows the four headline figures of the board', () => {
    renderBand(figures);
    expect(screen.getByTestId('open-value')).toHaveTextContent('$50,000');
    expect(screen.getByText('2 open deals')).toBeInTheDocument();
    expect(screen.getByTestId('expected-revenue')).toHaveTextContent('$9,500');
    expect(screen.getByTestId('late-count')).toHaveTextContent('1');
    expect(screen.getByTestId('won-this-month')).toHaveTextContent('$10,400');
    expect(screen.getByText('2 deals')).toBeInTheDocument();
  });

  it('says "1 open deal" in the singular', () => {
    renderBand(boardWithTotals([deal({ stage: 'new', value: 5000 })]));
    expect(screen.getByText('1 open deal')).toBeInTheDocument();
  });

  it('shows zero figures for an empty pipeline', () => {
    renderBand(boardWithTotals([]));
    expect(screen.getByTestId('open-value')).toHaveTextContent('$0');
    expect(screen.getByText('0 open deals')).toBeInTheDocument();
    expect(screen.getByTestId('late-count')).toHaveTextContent('0');
    expect(screen.getByTestId('won-this-month')).toHaveTextContent('$0');
    expect(screen.getByText('0 deals')).toBeInTheDocument();
  });

  it('shows the title, search and New deal, but no figures, until the board has loaded', () => {
    renderBand(undefined);
    expect(screen.getByRole('heading', { name: 'Pipeline' })).toBeInTheDocument();
    expect(screen.getByRole('searchbox', { name: 'Search the board' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'New deal' })).toBeInTheDocument();
    expect(screen.queryByTestId('open-value')).not.toBeInTheDocument();
  });

  it('has no dark-mode toggle: the theme is in the user menu', () => {
    renderBand(undefined);
    const names = screen
      .getAllByRole('button')
      .map((button) => button.getAttribute('aria-label') ?? button.textContent?.trim());
    expect(names).toEqual(['New deal']);
    expect(screen.queryByRole('button', { name: 'Dark mode' })).not.toBeInTheDocument();
  });

  it('asks for a new deal', async () => {
    const { onNew } = renderBand(board([]));
    await userEvent.setup().click(screen.getByRole('button', { name: 'New deal' }));
    expect(onNew).toHaveBeenCalledTimes(1);
  });

  describe('search', () => {
    function Searching() {
      const [search, setSearch] = useState('');
      return <PipelineBand board={figures} search={search} onSearch={setSearch} onNew={vi.fn()} />;
    }

    it('says what it is showing, and how to drag again, while there is a search', async () => {
      renderWithApp(<Searching />);
      const user = userEvent.setup();
      expect(screen.queryByText(/Showing cards that match/)).not.toBeInTheDocument();

      await user.type(screen.getByRole('searchbox', { name: 'Search the board' }), 'Contoso');
      expect(
        screen.getByText('Showing cards that match “Contoso”. Clear the search to drag cards.'),
      ).toBeInTheDocument();

      await user.clear(screen.getByRole('searchbox', { name: 'Search the board' }));
      expect(screen.queryByText(/Showing cards that match/)).not.toBeInTheDocument();
    });

    it('reports what is typed', async () => {
      const { onSearch } = renderBand(figures);
      await userEvent
        .setup()
        .type(screen.getByRole('searchbox', { name: 'Search the board' }), 'a');
      expect(onSearch).toHaveBeenCalledWith('a');
    });
  });
});
