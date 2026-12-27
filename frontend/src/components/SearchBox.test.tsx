import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SEARCH_PAUSE_MS, type SearchResults } from '../api/search';
import { failure, fakeApi } from '../test/render';
import { SearchBox } from './SearchBox';

const NONE: SearchResults = { organizations: [], contacts: [], deals: [] };

// Two organizations, two contacts and one deal, which is five results in all.
const NORTH: SearchResults = {
  organizations: [
    { id: 1, name: 'Northwind Labs', industry: 'Software' },
    { id: 4, name: 'Northern Freight', industry: null },
  ],
  contacts: [
    { id: 2, name: 'Maya Chen', job_title: 'CTO', organization_name: 'Northwind Labs' },
    { id: 5, name: 'Noah Reed', job_title: null, organization_name: 'Northern Freight' },
  ],
  deals: [
    { id: 3, name: 'Annual renewal', organization_name: 'Northwind Labs', stage: 'proposal' },
  ],
};

function CurrentPath() {
  return <p data-testid="path">{useLocation().pathname}</p>;
}

function renderBox() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <SearchBox />
        <CurrentPath />
        <button type="button">Elsewhere</button>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const box = () => screen.getByRole('combobox', { name: 'Search all records' });
const resultNames = () => screen.getAllByRole('option').map((option) => option.textContent);

beforeEach(() => vi.useFakeTimers({ shouldAdvanceTime: true }));
afterEach(() => vi.useRealTimers());

function setUp() {
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
  renderBox();
  return user;
}

/** Types into the box, then waits out the pause so the list opens. */
async function search(user: ReturnType<typeof setUp>, text: string) {
  await user.type(box(), text);
  await act(() => vi.advanceTimersByTimeAsync(SEARCH_PAUSE_MS));
}

describe('SearchBox', () => {
  it('opens a list after a pause in typing, with the matches under a heading for each kind', async () => {
    const calls = fakeApi({ 'GET /api/search?q=north': () => NORTH });
    const user = setUp();

    await user.type(box(), 'north');
    expect(calls).toEqual([]);
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    await act(() => vi.advanceTimersByTimeAsync(SEARCH_PAUSE_MS));

    const groups = within(await screen.findByRole('listbox')).getAllByRole('group');
    expect(groups).toHaveLength(3);
    expect(groups[0]).toHaveAccessibleName('Organizations');
    expect(groups[1]).toHaveAccessibleName('Contacts');
    expect(groups[2]).toHaveAccessibleName('Deals');
    expect(groups.map((group) => within(group).getAllByRole('option').length)).toEqual([2, 2, 1]);
    expect(calls).toHaveLength(1);
  });

  it('leaves out a kind with no match', async () => {
    fakeApi({
      'GET /api/search?q=maya': () => ({ ...NONE, contacts: NORTH.contacts.slice(0, 1) }),
    });
    const user = setUp();

    await search(user, 'maya');

    const groups = within(await screen.findByRole('listbox')).getAllByRole('group');
    expect(groups).toHaveLength(1);
    expect(groups[0]).toHaveAccessibleName('Contacts');
  });

  it('shows each result with its name and a second line, a deal with its stage chip', async () => {
    fakeApi({ 'GET /api/search?q=north': () => NORTH });
    const user = setUp();

    await search(user, 'north');

    await screen.findByRole('listbox');
    expect(resultNames()).toEqual([
      'Northwind LabsSoftware',
      'Northern Freight',
      'Maya ChenCTO · Northwind Labs',
      'Noah ReedNorthern Freight',
      'Annual renewalNorthwind LabsProposal',
    ]);
  });

  it('says so when nothing matches', async () => {
    fakeApi({ 'GET /api/search?q=acme': () => NONE });
    const user = setUp();

    await search(user, 'acme');

    expect(await screen.findByText('No matches for “acme”')).toBeInTheDocument();
    expect(screen.queryByRole('option')).not.toBeInTheDocument();
  });

  it('tells screen readers how many results there are', async () => {
    fakeApi({ 'GET /api/search?q=north': () => NORTH });
    const user = setUp();

    await search(user, 'north');

    await screen.findByRole('listbox');
    expect(screen.getByRole('status')).toHaveTextContent('5 results');
    expect(box()).toHaveAttribute('aria-expanded', 'true');
  });

  it('tells screen readers which result is highlighted, and where it is among them all', async () => {
    fakeApi({ 'GET /api/search?q=north': () => NORTH });
    const user = setUp();
    await search(user, 'north');
    await screen.findByRole('listbox');

    await user.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}');

    const highlighted = screen.getByRole('option', { selected: true });
    expect(highlighted).toHaveTextContent('Maya Chen');
    expect(box()).toHaveAttribute('aria-activedescendant', highlighted.id);
    expect(highlighted).toHaveAttribute('aria-posinset', '3');
    expect(highlighted).toHaveAttribute('aria-setsize', '5');
    expect(box()).toHaveFocus();
  });

  it('moves the highlight with the arrow keys across the groups, round the ends', async () => {
    fakeApi({ 'GET /api/search?q=north': () => NORTH });
    const user = setUp();
    await search(user, 'north');
    await screen.findByRole('listbox');
    const highlight = () => screen.queryByRole('option', { selected: true })?.textContent;

    expect(highlight()).toBeUndefined();
    await user.keyboard('{ArrowDown}');
    expect(highlight()).toContain('Northwind Labs');
    await user.keyboard('{ArrowDown}{ArrowDown}');
    expect(highlight()).toContain('Maya Chen');
    await user.keyboard('{ArrowUp}');
    expect(highlight()).toContain('Northern Freight');
    await user.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}{ArrowDown}');
    expect(highlight()).toContain('Northwind Labs'); // past the last, back to the first
    await user.keyboard('{ArrowUp}');
    expect(highlight()).toContain('Annual renewal'); // before the first, to the last
  });

  it('starts from the last result when the up arrow comes first', async () => {
    fakeApi({ 'GET /api/search?q=north': () => NORTH });
    const user = setUp();
    await search(user, 'north');
    await screen.findByRole('listbox');

    await user.keyboard('{ArrowUp}');

    expect(screen.getByRole('option', { selected: true })).toHaveTextContent('Annual renewal');
  });

  it('opens the highlighted result on Enter, and clears and closes the box', async () => {
    fakeApi({ 'GET /api/search?q=north': () => NORTH });
    const user = setUp();
    await search(user, 'north');
    await screen.findByRole('listbox');

    await user.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}{ArrowDown}{Enter}');

    expect(screen.getByTestId('path')).toHaveTextContent('/contacts/5');
    expect(box()).toHaveValue('');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it.each([
    ['Northwind Labs', '/organizations/1'],
    ['Maya Chen', '/contacts/2'],
    ['Annual renewal', '/deals/3'],
  ])('opens the page of %s when it is clicked, and clears the box', async (name, path) => {
    fakeApi({ 'GET /api/search?q=north': () => NORTH });
    const user = setUp();
    await search(user, 'north');

    // The result's name comes first, ahead of its second line, which can name the same company.
    await user.click(await screen.findByRole('option', { name: new RegExp(`^${name}`) }));

    expect(screen.getByTestId('path')).toHaveTextContent(path);
    expect(box()).toHaveValue('');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('does nothing on Enter when no result is highlighted', async () => {
    fakeApi({ 'GET /api/search?q=north': () => NORTH });
    const user = setUp();
    await search(user, 'north');
    await screen.findByRole('listbox');

    await user.keyboard('{Enter}');

    expect(screen.getByTestId('path')).toHaveTextContent('/');
    expect(screen.getByRole('listbox')).toBeInTheDocument();
    expect(box()).toHaveValue('north');
  });

  it('highlights the result the pointer moves over', async () => {
    fakeApi({ 'GET /api/search?q=north': () => NORTH });
    const user = setUp();
    await search(user, 'north');

    await user.hover(await screen.findByRole('option', { name: /Noah Reed/ }));

    expect(screen.getByRole('option', { selected: true })).toHaveTextContent('Noah Reed');
  });

  it('closes the list on Escape, keeping what was typed, and the arrow keys bring it back', async () => {
    fakeApi({ 'GET /api/search?q=north': () => NORTH });
    const user = setUp();
    await search(user, 'north');
    await screen.findByRole('listbox');

    await user.keyboard('{Escape}');

    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(box()).toHaveAttribute('aria-expanded', 'false');
    expect(box()).toHaveValue('north');

    await user.keyboard('{ArrowDown}');

    expect(screen.getByRole('listbox')).toBeInTheDocument();
  });

  it('closes the list when focus goes elsewhere, and opens it again when focus comes back', async () => {
    fakeApi({ 'GET /api/search?q=north': () => NORTH });
    const user = setUp();
    await search(user, 'north');
    await screen.findByRole('listbox');

    await user.click(screen.getByRole('button', { name: 'Elsewhere' }));
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();

    await user.click(box());
    expect(screen.getByRole('listbox')).toBeInTheDocument();
  });

  it('keeps the list open while focus moves to something inside it', async () => {
    fakeApi({ 'GET /api/search?q=north': () => NORTH });
    const user = setUp();
    await search(user, 'north');
    const option = await screen.findByRole('option', { name: /^Maya Chen/ });

    fireEvent.blur(box(), { relatedTarget: option });

    expect(screen.getByRole('listbox')).toBeInTheDocument();
  });

  it('does nothing on the arrow keys when there is nothing to move through', async () => {
    const calls = fakeApi({});
    const user = setUp();

    await user.click(box());
    await user.keyboard('{ArrowDown}{ArrowUp}');

    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(box()).toHaveValue('');
    expect(calls).toEqual([]);
  });

  it('closes the list when the box is cleared', async () => {
    fakeApi({ 'GET /api/search?q=north': () => NORTH });
    const user = setUp();
    await search(user, 'north');
    await screen.findByRole('listbox');

    await user.clear(box());

    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('keeps the last results up while a longer search loads', async () => {
    let release = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    fakeApi({
      'GET /api/search?q=north': () => NORTH,
      'GET /api/search?q=northw': async () => {
        await held;
        return { ...NONE, organizations: NORTH.organizations.slice(0, 1) };
      },
    });
    const user = setUp();
    await search(user, 'north');
    await screen.findByRole('listbox');

    await search(user, 'w');
    expect(screen.getAllByRole('option')).toHaveLength(5);

    release();
    await act(() => vi.advanceTimersByTimeAsync(0));
    expect(await screen.findAllByRole('option')).toHaveLength(1);
  });

  it('waits for the answer before saying a longer search has no matches', async () => {
    let release = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    fakeApi({
      'GET /api/search?q=zz': () => NONE,
      'GET /api/search?q=zzz': async () => {
        await held;
        return NONE;
      },
    });
    const user = setUp();
    await search(user, 'zz');
    expect(await screen.findByText('No matches for “zz”')).toBeInTheDocument();

    await search(user, 'z');
    expect(screen.queryByText(/No matches/)).not.toBeInTheDocument();

    release();
    expect(await screen.findByText('No matches for “zzz”')).toBeInTheDocument();
  });

  it("shows the server's message when the search fails", async () => {
    fakeApi({ 'GET /api/search?q=north': () => failure(500, 'The server had a problem.') });
    const user = setUp();

    await search(user, 'north');

    expect(await screen.findByRole('alert')).toHaveTextContent('The server had a problem.');
  });
});
