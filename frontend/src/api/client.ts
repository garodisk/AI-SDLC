// A small fetch wrapper for the JSON API. Errors carry the server's `detail` message.
import type { QueryClient, QueryKey } from '@tanstack/react-query';
import type { components } from './schema';

export type Schemas = components['schemas'];

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export async function api<T>(
  path: string,
  options: { method?: string; body?: unknown } = {},
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      method: options.method ?? 'GET',
      headers: options.body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });
  } catch {
    throw new ApiError(
      "Can't reach Accountable's server. Check that it's running, then try again.",
      0,
    );
  }
  if (response.status === 204) return undefined as T;
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    const detail =
      typeof payload?.detail === 'string' ? payload.detail : 'Something went wrong. Try again.';
    throw new ApiError(detail, response.status);
  }
  return payload as T;
}

/** The roots of every query key, so writes can say exactly what they refresh. */
export const KEYS = {
  organizations: ['organizations'],
  contacts: ['contacts'],
  deals: ['deals'],
  pipeline: ['pipeline'],
  dashboard: ['dashboard'],
  settings: ['settings'],
  deleteImpact: ['delete-impact'],
} as const satisfies Record<string, QueryKey>;

export function refresh(client: QueryClient, keys: QueryKey[]): Promise<unknown> {
  return Promise.all(keys.map((queryKey) => client.invalidateQueries({ queryKey })));
}
