import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { SEARCH_PAUSE_MS } from '../api/search';
import { fakeApi, type Routes as ApiRoutes } from '../test/render';
import { AppShell } from './AppShell';

const ME = { id: 'u-1', email: 'maya.chen@acme.com', name: 'Maya Chen', initials: 'MC' };

function renderAt(path: string, routes: ApiRoutes = {}) {
  fakeApi({ 'GET /api/me': () => ME, ...routes });
  return render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route element={<AppShell />}>
            <Route index element={<h1>Dashboard page</h1>} />
            <Route path="contacts" element={<h1>Contacts page</h1>} />
            <Route path="deals" element={<h1>Deals page</h1>} />
            <Route path="deals/:id" element={<h1>A deal</h1>} />
            <Route path="loading" element={null} />
          </Route>
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

afterEach(() => vi.useRealTimers());

describe('AppShell', () => {
  it('shows the sidebar beside the page for the current route', () => {
    renderAt('/deals');
    expect(screen.getByRole('navigation', { name: 'Sections' })).toBeInTheDocument();
    expect(screen.getByRole('main')).toContainElement(
      screen.getByRole('heading', { name: 'Deals page' }),
    );
  });

  it('does not put the sidebar inside the main area', () => {
    renderAt('/');
    expect(screen.getByRole('main')).not.toContainElement(
      screen.getByRole('navigation', { name: 'Sections' }),
    );
  });

  it('changes the page, and the current section, when a sidebar link is followed', async () => {
    renderAt('/');
    const user = userEvent.setup();
    expect(screen.getByRole('heading', { name: 'Dashboard page' })).toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: 'Contacts' }));

    expect(screen.getByRole('heading', { name: 'Contacts page' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Dashboard page' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Contacts' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Dashboard' })).not.toHaveAttribute('aria-current');
  });

  it.each(['/', '/deals', '/contacts'])(
    'puts the search box and the user menu at the top of the main area on %s, above the page',
    async (path) => {
      renderAt(path);

      const search = screen.getByRole('combobox', { name: 'Search all records' });
      const menu = await screen.findByRole('button', { name: 'User menu' });
      const page = screen.getByRole('heading', { level: 1 });
      expect(screen.getByRole('main')).toContainElement(search);
      expect(screen.getByRole('main')).toContainElement(menu);
      for (const inTopBar of [search, menu]) {
        expect(
          inTopBar.compareDocumentPosition(page) & Node.DOCUMENT_POSITION_FOLLOWING,
        ).toBeTruthy();
      }
    },
  );

  it('keeps the search box and the user menu while the page has nothing to show yet', async () => {
    renderAt('/loading');

    expect(screen.getByRole('main')).toContainElement(
      screen.getByRole('combobox', { name: 'Search all records' }),
    );
    expect(screen.getByRole('main')).toContainElement(
      await screen.findByRole('button', { name: 'User menu' }),
    );
  });

  it("opens a search result's page in the main area, from any page", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    renderAt('/contacts', {
      'GET /api/search?q=renew': () => ({
        organizations: [],
        contacts: [],
        deals: [
          { id: 7, name: 'Annual renewal', organization_name: 'Northwind Labs', stage: 'won' },
        ],
      }),
    });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });

    await user.type(screen.getByRole('combobox', { name: 'Search all records' }), 'renew');
    await act(() => vi.advanceTimersByTimeAsync(SEARCH_PAUSE_MS));
    await user.click(await screen.findByRole('option', { name: /Annual renewal/ }));

    expect(screen.getByRole('heading', { name: 'A deal' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Contacts page' })).not.toBeInTheDocument();
  });
});
