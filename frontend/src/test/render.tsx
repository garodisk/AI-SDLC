// Renders a component with the app's providers, and fakes the API with `routes`.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import type { ReactElement } from 'react';
import { MemoryRouter } from 'react-router';
import { vi } from 'vitest';
import { Toaster } from '../components/Toaster';

export type Routes = Record<string, (body: unknown) => unknown>;

/**
 * Each key is "METHOD /path"; the handler's return value is the JSON response.
 * A handler can return a promise, to hold the answer back, or a `Response`, such as
 * `failure(422, '…')`, to answer with that.
 */
export function fakeApi(routes: Routes) {
  const calls: { method: string; path: string; body: unknown }[] = [];
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const method = init?.method ?? 'GET';
    const path = String(input);
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ method, path, body });
    const handler = routes[`${method} ${path}`];
    if (!handler)
      return new Response(JSON.stringify({ detail: `No fake for ${method} ${path}` }), {
        status: 404,
      });
    const result = await handler(body);
    if (result instanceof Response) return result;
    return result === undefined
      ? new Response(null, { status: 204 })
      : new Response(JSON.stringify(result), { status: 200 });
  });
  vi.stubGlobal('fetch', fetchMock);
  return calls;
}

/** An error answer, shaped like the API's. */
export function failure(status: number, detail: string): Response {
  return new Response(JSON.stringify({ detail }), { status });
}

export function renderWithApp(ui: ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <Toaster>{ui}</Toaster>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

/**
 * A button in a toast, once a click can reach it. After a toast appears, Radix keeps the toast
 * area `pointer-events: none` until its next render, which a test can beat.
 */
export async function findToastButton(name: string) {
  const button = await screen.findByRole('button', { name });
  await waitFor(() => expect(getComputedStyle(button).pointerEvents).not.toBe('none'));
  return button;
}
