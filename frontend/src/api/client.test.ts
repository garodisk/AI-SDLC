import { QueryClient } from '@tanstack/react-query';
import { renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SESSION_STORAGE_KEY, startSession, useSession } from '../lib/session';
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

let stopSession = () => {};

/** Signs in the way the app finds a person who already is: a session kept in the browser. */
function signInWithStoredSession() {
  const session = { access_token: 'the-token', expires_at: Date.now() / 1000 + 3600 };
  localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
  stopSession = startSession();
}

afterEach(() => {
  stopSession();
  stopSession = () => {};
  vi.unstubAllGlobals();
});

describe('api', () => {
  it('sends the request at once, without waiting a turn, when nobody is signed in', () => {
    const fetchMock = stubFetch(jsonResponse([]));

    void api('/api/contacts');

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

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

describe('api, signed in', () => {
  it('sends the token with a read', async () => {
    const fetchMock = stubFetch(jsonResponse([]));
    signInWithStoredSession();

    await api('/api/contacts');

    expect(sentRequest(fetchMock).headers).toEqual({ Authorization: 'Bearer the-token' });
  });

  it('sends the request at once, without waiting a turn, while the token is good', () => {
    const fetchMock = stubFetch(jsonResponse([]));
    signInWithStoredSession();

    void api('/api/contacts');

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('sends the token with a write, beside its content type', async () => {
    const fetchMock = stubFetch(jsonResponse({ id: 3 }));
    signInWithStoredSession();

    await api('/api/contacts', { method: 'POST', body: { name: 'Maya Chen' } });

    expect(sentRequest(fetchMock).headers).toEqual({
      'Content-Type': 'application/json',
      Authorization: 'Bearer the-token',
    });
  });

  it('ends the session when the server says to sign in, and still fails with its message', async () => {
    stubFetch(jsonResponse({ detail: 'Sign in to continue.' }, 401));
    signInWithStoredSession();
    const { result } = renderHook(useSession);
    expect(result.current).toBe('signed-in');

    const error = await failureOf(api('/api/deals'));

    expect(error.message).toBe('Sign in to continue.');
    expect(error.status).toBe(401);
    expect(result.current).toBe('signed-out');
    expect(localStorage.getItem(SESSION_STORAGE_KEY)).toBeNull();
  });

  it.each([403, 404, 422, 500, 503])(
    'keeps the session when the answer is a %i',
    async (status) => {
      stubFetch(jsonResponse({ detail: 'No.' }, status));
      signInWithStoredSession();

      await failureOf(api('/api/deals'));

      expect(renderHook(useSession).result.current).toBe('signed-in');
      expect(localStorage.getItem(SESSION_STORAGE_KEY)).not.toBeNull();
    },
  );

  it('keeps the session when the server cannot be reached', async () => {
    stubFetch(new TypeError('Failed to fetch'));
    signInWithStoredSession();

    await failureOf(api('/api/deals'));

    expect(renderHook(useSession).result.current).toBe('signed-in');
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
