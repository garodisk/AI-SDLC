import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { fakeApi } from '../test/render';
import { TopBar } from './TopBar';

function renderTopBar() {
  fakeApi({
    'GET /api/me': () => ({
      id: 'u-1',
      email: 'maya.chen@acme.com',
      name: 'Maya Chen',
      initials: 'MC',
    }),
  });
  return render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <MemoryRouter>
        <TopBar />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('TopBar', () => {
  it('has the search box for finding any record', () => {
    renderTopBar();

    expect(screen.getByRole('combobox', { name: 'Search all records' })).toBeInTheDocument();
  });

  it("holds the search in its own landmark, apart from a table's filter box", () => {
    renderTopBar();

    const search = screen.getByRole('search');
    expect(within(search).getByRole('combobox')).toBeInTheDocument();
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument();
  });

  it("has the user menu's button, after the search box", async () => {
    renderTopBar();

    const menu = await screen.findByRole('button', { name: 'User menu' });
    const search = screen.getByRole('combobox', { name: 'Search all records' });
    expect(search.compareDocumentPosition(menu) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(await screen.findByText('MC')).toBeInTheDocument();
  });

  it('has no other button, so nothing sits empty beside the user menu', () => {
    renderTopBar();

    expect(screen.getAllByRole('button')).toHaveLength(1);
  });
});
