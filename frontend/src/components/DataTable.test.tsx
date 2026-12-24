import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { renderWithApp } from '../test/render';
import { columnsFor, DataTable, numeric } from './DataTable';

interface Row {
  id: number;
  name: string;
  city: string;
  value: number;
  date: string;
}

const column = columnsFor<Row>();
const columns = [
  column.accessor('name', { header: 'Name' }),
  column.accessor('city', { header: 'City' }),
  column.accessor('value', { header: 'Value', ...numeric }),
  column.accessor('date', { header: 'Date', sortFn: 'text' }),
];
const rows: Row[] = [
  { id: 1, name: 'beta', city: 'Leeds', value: 9, date: '2026-03-01' },
  { id: 2, name: 'Alpha', city: 'York', value: 100, date: '2025-12-31' },
  { id: 3, name: 'gamma', city: 'Acme Town', value: 20, date: '2026-01-15' },
];

function setup() {
  const handlers = { onOpen: vi.fn(), onEdit: vi.fn(), onDelete: vi.fn() };
  renderWithApp(
    <DataTable
      label="Things"
      data={rows}
      columns={columns}
      initialSort={[{ id: 'name', desc: false }]}
      rowLabel={(r) => r.name}
      {...handlers}
    />,
  );
  return handlers;
}

const names = () =>
  screen
    .getAllByRole('row')
    .slice(1)
    .map((row) => within(row).getAllByRole('cell')[0].textContent);

describe('DataTable', () => {
  it('sorts text ignoring case, by default ascending', () => {
    setup();
    expect(names()).toEqual(['Alpha', 'beta', 'gamma']);
  });

  it('sorts numbers as numbers and dates as dates, both ways, with aria-sort', async () => {
    setup();
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /Value/ }));
    expect(names()).toEqual(['beta', 'gamma', 'Alpha']);
    expect(screen.getByRole('columnheader', { name: /Value/ })).toHaveAttribute(
      'aria-sort',
      'ascending',
    );
    await user.click(screen.getByRole('button', { name: /Value/ }));
    expect(names()).toEqual(['Alpha', 'gamma', 'beta']);
    expect(screen.getByRole('columnheader', { name: /Value/ })).toHaveAttribute(
      'aria-sort',
      'descending',
    );
    await user.click(screen.getByRole('button', { name: /Date/ }));
    expect(names()).toEqual(['Alpha', 'gamma', 'beta']);
  });

  it('searches any text column, ignoring case', async () => {
    setup();
    const user = userEvent.setup();
    await user.type(screen.getByRole('searchbox'), 'YORK');
    expect(names()).toEqual(['Alpha']);
    await user.clear(screen.getByRole('searchbox'));
    await user.type(screen.getByRole('searchbox'), 'acme');
    expect(names()).toEqual(['gamma']);
  });

  it('says when nothing matches, and clears the search', async () => {
    setup();
    const user = userEvent.setup();
    await user.type(screen.getByRole('searchbox'), 'zzz');
    expect(screen.getByText('No matches for “zzz”')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(names()).toHaveLength(3);
  });

  it('opens rows, and has labelled Edit and Delete buttons', async () => {
    const handlers = setup();
    const user = userEvent.setup();
    await user.click(screen.getByText('York'));
    expect(handlers.onOpen).toHaveBeenCalledWith(rows[1]);
    await user.click(screen.getByRole('button', { name: 'Edit beta' }));
    expect(handlers.onEdit).toHaveBeenCalledWith(rows[0]);
    await user.click(screen.getByRole('button', { name: 'Delete gamma' }));
    expect(handlers.onDelete).toHaveBeenCalledWith(rows[2]);
    expect(handlers.onOpen).toHaveBeenCalledTimes(1);
  });
});
