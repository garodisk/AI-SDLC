// Helpers for testing the API hooks: render a hook with a query client, and see which lists a write refreshes.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { useContacts } from '../api/contacts';
import { useDashboard } from '../api/dashboard';
import { useDeals } from '../api/deals';
import { useOrganizations } from '../api/organizations';
import { usePipeline } from '../api/pipeline';
import { fakeApi, type Routes } from './render';

export function renderHookWithClient<T>(hook: () => T) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return { ...renderHook(hook, { wrapper }), client };
}

/** The lists the app keeps on screen, and where they are fetched from. */
const LIST_PATHS = {
  contacts: '/api/contacts',
  organizations: '/api/organizations',
  deals: '/api/deals?filter=all',
  pipeline: '/api/pipeline',
  dashboard: '/api/dashboard',
};

export type ListName = keyof typeof LIST_PATHS;

const LIST_ROUTES: Routes = Object.fromEntries(
  Object.values(LIST_PATHS).map((path) => [`GET ${path}`, () => []]),
);

function useWatchedLists() {
  useContacts();
  useOrganizations();
  useDeals();
  usePipeline();
  useDashboard();
}

/**
 * Renders `hook` while every list is on screen, as on the pages, and waits for them to load.
 * `routes` fakes the API for the hook itself.
 */
export async function renderBesideLists<T>(hook: () => T, routes: Routes) {
  const calls = fakeApi({ ...LIST_ROUTES, ...routes });
  const rendered = renderHookWithClient(() => {
    useWatchedLists();
    return hook();
  });
  await waitFor(() => {
    const queries = rendered.client.getQueryCache().getAll();
    expect(queries.length).toBeGreaterThanOrEqual(Object.keys(LIST_PATHS).length);
    expect(queries.every((query) => query.state.status === 'success')).toBe(true);
  });
  return { ...rendered, calls };
}

/** The lists fetched again after the first write, in alphabetical order. */
export function listsRefreshedAfterWrite(calls: { method: string; path: string }[]): ListName[] {
  const firstWrite = calls.findIndex((call) => call.method !== 'GET');
  const refetched = calls.slice(firstWrite + 1).filter((call) => call.method === 'GET');
  return (Object.keys(LIST_PATHS) as ListName[])
    .filter((name) => refetched.some((call) => call.path === LIST_PATHS[name]))
    .sort();
}
