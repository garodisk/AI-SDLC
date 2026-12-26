import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { App } from './App';
import { Toaster } from './components/Toaster';
import { THEME_CACHE_KEY } from './lib/theme';
import { APP_ROUTES } from './test/appData';
import { failure, fakeApi } from './test/render';

function renderAppAt(path: string) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <Toaster>
          <App />
        </Toaster>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function pageHeading(name: string | RegExp) {
  return screen.findByRole('heading', { level: 1, name });
}

describe('App', () => {
  it.each([
    ['/', 'Dashboard', 'No follow-ups due in the next 7 days.'],
    ['/pipeline', 'Pipeline', 'Annual renewal'],
    ['/deals', 'Deals', 'Annual renewal'],
    ['/contacts', 'Contacts', 'Maya Chen'],
    ['/organizations', 'Organizations', 'Northwind Labs'],
  ])('shows the %s page, with what the server sent', async (path, heading, loaded) => {
    fakeApi(APP_ROUTES);

    renderAppAt(path);

    expect(await pageHeading(heading)).toBeInTheDocument();
    expect(await screen.findByText(loaded)).toBeInTheDocument();
  });

  it.each([
    ['/deals/3', 'Annual renewal'],
    ['/contacts/2', 'Maya Chen'],
    ['/organizations/1', 'Northwind Labs'],
  ])('shows the record at %s', async (path, name) => {
    fakeApi(APP_ROUTES);

    renderAppAt(path);

    expect(await pageHeading(new RegExp(name))).toBeInTheDocument();
  });

  it('has every page inside the app shell, with the sidebar', async () => {
    fakeApi(APP_ROUTES);

    renderAppAt('/deals');

    const sections = screen.getByRole('navigation', { name: 'Sections' });
    expect(sections).toBeInTheDocument();
    expect(await pageHeading('Deals')).toBeInTheDocument();
    for (const link of ['Dashboard', 'Pipeline', 'Deals', 'Contacts', 'Organizations']) {
      expect(screen.getByRole('link', { name: link })).toBeInTheDocument();
    }
  });

  it('moves between pages with the sidebar', async () => {
    fakeApi(APP_ROUTES);
    renderAppAt('/');
    const user = userEvent.setup();
    expect(await pageHeading('Dashboard')).toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: 'Contacts' }));

    expect(await pageHeading('Contacts')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 1, name: 'Dashboard' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Contacts' })).toHaveAttribute('aria-current', 'page');
  });

  it('says so when a page does not exist, and keeps the sidebar', () => {
    fakeApi(APP_ROUTES);

    renderAppAt('/invoices');

    expect(screen.getByText("That page doesn't exist.")).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Sections' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Dark mode' })).toBeInTheDocument();
  });

  it('says so when a path goes deeper than any page does', () => {
    fakeApi(APP_ROUTES);

    renderAppAt('/deals/3/edit');

    expect(screen.getByText("That page doesn't exist.")).toBeInTheDocument();
  });

  it("starts in the mode the backend holds, even when the browser's copy says otherwise", async () => {
    localStorage.setItem(THEME_CACHE_KEY, 'light');
    fakeApi({ ...APP_ROUTES, 'GET /api/settings': () => ({ theme: 'dark' }) });

    renderAppAt('/');

    await waitFor(() => expect(document.documentElement).toHaveAttribute('data-theme', 'dark'));
    expect(localStorage.getItem(THEME_CACHE_KEY)).toBe('dark');
  });

  it('keeps the browser mode when the backend cannot say', async () => {
    localStorage.setItem(THEME_CACHE_KEY, 'dark');
    document.documentElement.dataset.theme = 'dark';
    fakeApi({
      ...APP_ROUTES,
      'GET /api/settings': () => failure(500, 'The server had a problem.'),
    });

    renderAppAt('/');

    expect(await pageHeading('Dashboard')).toBeInTheDocument();
    expect(document.documentElement).toHaveAttribute('data-theme', 'dark');
  });

  it('says so when a record does not exist', async () => {
    fakeApi({ ...APP_ROUTES, 'GET /api/deals/99': () => failure(404, "That deal doesn't exist.") });

    renderAppAt('/deals/99');

    expect(await screen.findByRole('alert')).toHaveTextContent("That deal doesn't exist.");
  });
});
