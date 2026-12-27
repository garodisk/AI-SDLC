import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { App } from './App';
import { Toaster } from './components/Toaster';
import { SESSION_STORAGE_KEY, signOut } from './lib/session';
import { THEME_CACHE_KEY } from './lib/theme';
import { APP_ROUTES } from './test/appData';
import { failure, fakeApi } from './test/render';

const HOUR = 3600;
const TEST_MODE = { mode: 'test', supabase_url: null, publishable_key: null };

/** What the browser keeps for someone who signed in before, in test mode. */
function keepSession(expiresAt = Date.now() / 1000 + HOUR) {
  localStorage.setItem(
    SESSION_STORAGE_KEY,
    JSON.stringify({ access_token: 'access-test', expires_at: expiresAt }),
  );
}

function renderAppAt(path: string, { signedIn = true } = {}) {
  if (signedIn) keepSession();
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return {
    client,
    ...render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={[path]}>
          <Toaster>
            <App />
          </Toaster>
        </MemoryRouter>
      </QueryClientProvider>,
    ),
  };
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

describe('App, signed out', () => {
  it.each(['/', '/pipeline', '/deals/3', '/organizations', '/invoices'])(
    'shows the sign-in screen at %s, with no sidebar, and asks the API for nothing',
    (path) => {
      const calls = fakeApi(APP_ROUTES);

      renderAppAt(path, { signedIn: false });

      expect(screen.getByRole('heading', { level: 1, name: 'Sign in' })).toBeInTheDocument();
      expect(screen.queryByRole('navigation', { name: 'Sections' })).not.toBeInTheDocument();
      expect(calls).toEqual([]);
    },
  );

  it('does not load the stored theme', () => {
    const calls = fakeApi(APP_ROUTES);

    renderAppAt('/', { signedIn: false });

    expect(calls.some(({ path }) => path === '/api/settings')).toBe(false);
  });

  it('is signed out for a session that ran out', () => {
    keepSession(Date.now() / 1000 - 10);
    fakeApi(APP_ROUTES);

    renderAppAt('/', { signedIn: false });

    expect(screen.getByRole('heading', { level: 1, name: 'Sign in' })).toBeInTheDocument();
  });

  it('opens the page that was asked for once the person has signed in', async () => {
    fakeApi({
      ...APP_ROUTES,
      'GET /api/config': () => TEST_MODE,
      'POST /api/test-sign-in': () => ({ access_token: 'access-test', expires_in: HOUR }),
    });
    renderAppAt('/deals/3', { signedIn: false });
    const user = userEvent.setup();

    await user.type(screen.getByLabelText('Email'), 'test@accountable.test');
    await user.type(screen.getByLabelText('Password'), 'test{Enter}');

    expect(await pageHeading(/Annual renewal/)).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Sections' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 1, name: 'Sign in' })).not.toBeInTheDocument();
  });
});

describe('App, while the session ends', () => {
  it('shows only the page background while it finds out whether someone is signed in', async () => {
    localStorage.setItem(
      SESSION_STORAGE_KEY,
      JSON.stringify({
        access_token: 'access-old',
        refresh_token: 'refresh-old',
        expires_at: Date.now() / 1000 - 10,
      }),
    );
    let answer!: () => void;
    const renewed = new Promise<Record<string, unknown>>((resolve) => {
      answer = () =>
        resolve({
          access_token: 'access-new',
          refresh_token: 'refresh-new',
          expires_in: HOUR,
        });
    });
    fakeApi({
      ...APP_ROUTES,
      'GET /api/config': () => ({
        mode: 'supabase',
        supabase_url: 'https://project.supabase.test',
        publishable_key: 'a-key',
      }),
      'POST https://project.supabase.test/auth/v1/token?grant_type=refresh_token': () => renewed,
    });

    renderAppAt('/', { signedIn: false });
    await act(async () => {});

    expect(screen.queryByRole('heading')).not.toBeInTheDocument();
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
    answer();
    expect(await pageHeading('Dashboard')).toBeInTheDocument();
  });

  it('goes to the sign-in screen when the API says to sign in', async () => {
    fakeApi({ ...APP_ROUTES, 'GET /api/dashboard': () => failure(401, 'Sign in to continue.') });

    renderAppAt('/');

    expect(await pageHeading('Sign in')).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Sections' })).not.toBeInTheDocument();
  });

  it('clears what was loaded, so the next person here sees none of it', async () => {
    fakeApi(APP_ROUTES);
    const { client } = renderAppAt('/organizations');
    expect(await screen.findByText('Northwind Labs')).toBeInTheDocument();
    expect(client.getQueryCache().getAll().length).toBeGreaterThan(0);

    await act(() => signOut());

    expect(await pageHeading('Sign in')).toBeInTheDocument();
    expect(client.getQueryCache().getAll()).toEqual([]);
    expect(screen.queryByText('Northwind Labs')).not.toBeInTheDocument();
  });
});
