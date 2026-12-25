import { QueryClient } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api, ApiError, KEYS, refresh } from './client';

function stubFetch(answer: Response | Error) {
  const fetchMock = vi.fn<typeof fetch>(async () => {
    if (answer instanceof Error) throw answer;
    return answer;
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function sentRequest(fetchMock: ReturnType<typeof stubFetch>) {
  const [path, init] = fetchMock.mock.calls[0];
  return { path, method: init?.method, headers: init?.headers, body: init?.body };
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status });
}

async function failureOf(request: Promise<unknown>): Promise<ApiError> {
  return request.then(
    () => {
      throw new Error('Expected the request to fail');
    },
    (error: unknown) => error as ApiError,
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('api', () => {
  it('reads JSON with a GET, sending no body', async () => {
    const fetchMock = stubFetch(jsonResponse([{ id: 1 }]));

    await expect(api('/api/contacts')).resolves.toEqual([{ id: 1 }]);

    expect(sentRequest(fetchMock)).toEqual({
      path: '/api/contacts',
      method: 'GET',
      headers: undefined,
      body: undefined,
    });
  });

  it('sends a body as JSON, with the method it is given', async () => {
    const fetchMock = stubFetch(jsonResponse({ id: 3 }));

    await expect(
      api('/api/contacts/3', { method: 'PUT', body: { name: 'Maya Chen' } }),
    ).resolves.toEqual({
      id: 3,
    });

    expect(sentRequest(fetchMock)).toEqual({
      path: '/api/contacts/3',
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: '{"name":"Maya Chen"}',
    });
  });

  it('answers undefined when the server has nothing to say', async () => {
    stubFetch(new Response(null, { status: 204 }));

    await expect(api('/api/deals/1', { method: 'DELETE' })).resolves.toBeUndefined();
  });

  it("fails with the server's explanation and status", async () => {
    stubFetch(jsonResponse({ detail: "That deal doesn't exist." }, 404));

    const error = await failureOf(api('/api/deals/9'));

    expect(error).toBeInstanceOf(ApiError);
    expect(error.message).toBe("That deal doesn't exist.");
    expect(error.status).toBe(404);
  });

  it('falls back to a plain message when the explanation is not text', async () => {
    stubFetch(jsonResponse({ detail: [{ loc: ['body', 'name'], msg: 'Field required' }] }, 422));

    const error = await failureOf(api('/api/contacts', { method: 'POST', body: {} }));

    expect(error.message).toBe('Something went wrong. Try again.');
    expect(error.status).toBe(422);
  });

  it('falls back to a plain message when the failure is not JSON', async () => {
    stubFetch(new Response('<h1>Bad gateway</h1>', { status: 502 }));

    const error = await failureOf(api('/api/dashboard'));

    expect(error.message).toBe('Something went wrong. Try again.');
    expect(error.status).toBe(502);
  });

  it('says when the server cannot be reached', async () => {
    stubFetch(new TypeError('Failed to fetch'));

    const error = await failureOf(api('/api/dashboard'));

    expect(error.message).toBe(
      "Can't reach Accountable's server. Check that it's running, then try again.",
    );
    expect(error.status).toBe(0);
  });
});

describe('refresh', () => {
  it('marks the lists it is given as out of date, and leaves the others', async () => {
    const client = new QueryClient();
    client.setQueryData(KEYS.contacts, []);
    client.setQueryData([...KEYS.contacts, 7], { id: 7 });
    client.setQueryData(KEYS.deals, []);
    client.setQueryData(KEYS.dashboard, {});

    await refresh(client, [KEYS.contacts, KEYS.deals]);

    expect(client.getQueryState(KEYS.contacts)?.isInvalidated).toBe(true);
    expect(client.getQueryState([...KEYS.contacts, 7])?.isInvalidated).toBe(true);
    expect(client.getQueryState(KEYS.deals)?.isInvalidated).toBe(true);
    expect(client.getQueryState(KEYS.dashboard)?.isInvalidated).toBe(false);
  });
});
