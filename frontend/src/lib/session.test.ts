import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  endSession,
  getAccessToken,
  renewIfDue,
  SESSION_STORAGE_KEY,
  signIn,
  signOut,
  startSession,
  useSession,
  type StoredSession,
} from './session';

const NOW_MS = Date.UTC(2026, 11, 26, 9, 0, 0);
const HOUR = 3600;

const SUPABASE = 'https://project.supabase.test';
const SUPABASE_CONFIG = { mode: 'supabase', supabase_url: SUPABASE, publishable_key: 'a-key' };
const TEST_CONFIG = { mode: 'test', supabase_url: null, publishable_key: null };

const CONFIG = 'GET /api/config';
const TEST_SIGN_IN = 'POST /api/test-sign-in';
const PASSWORD_GRANT = `POST ${SUPABASE}/auth/v1/token?grant_type=password`;
const REFRESH_GRANT = `POST ${SUPABASE}/auth/v1/token?grant_type=refresh_token`;
const LOGOUT = `POST ${SUPABASE}/auth/v1/logout?scope=local`;

const MISMATCH = "That email and password don't match.";
const UNREACHABLE =
  "Couldn't reach the sign-in service. Check your internet connection and try again.";

type Call = { key: string; headers: Record<string, string>; body: unknown };
type Handler = (call: Call) => Response | Promise<Response>;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status });
}

function nowSeconds() {
  return Math.floor(Date.now() / 1000);
}

/** Supabase's answer to a sign-in or a renewal. */
function grant(name: string, lifetime = HOUR) {
  return {
    access_token: `access-${name}`,
    refresh_token: `refresh-${name}`,
    expires_in: lifetime,
    expires_at: nowSeconds() + lifetime,
  };
}

/** Answers each "METHOD url" with its handler. A handler that throws is a failed connection. */
function stubServer(handlers: Record<string, Handler>) {
  const calls: Call[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const key = `${init?.method ?? 'GET'} ${String(input)}`;
      const call = {
        key,
        headers: (init?.headers ?? {}) as Record<string, string>,
        body: init?.body ? JSON.parse(String(init.body)) : undefined,
      };
      calls.push(call);
      return handlers[key]?.(call) ?? json({ detail: `No stand-in for ${key}` }, 404);
    }),
  );
  return {
    calls,
    called: (key: string) => calls.filter((call) => call.key === key),
  };
}

function unreachable(): never {
  throw new TypeError('Failed to fetch');
}

function stored(): StoredSession | null {
  const raw = localStorage.getItem(SESSION_STORAGE_KEY);
  return raw ? (JSON.parse(raw) as StoredSession) : null;
}

function keepInBrowser(session: StoredSession) {
  localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
}

/** What a second tab does to the shared storage; the `storage` event is how this tab hears it. */
function changeInAnotherTab(session: StoredSession | null) {
  if (session) keepInBrowser(session);
  else localStorage.removeItem(SESSION_STORAGE_KEY);
  window.dispatchEvent(new StorageEvent('storage', { key: SESSION_STORAGE_KEY }));
}

/** jsdom has no browser locks. This one lets one holder in at a time, whatever the name. */
function installLocks() {
  let queue: Promise<unknown> = Promise.resolve();
  const locks = {
    request: (_name: string, task: () => Promise<void>) => {
      const turn = queue.then(task);
      queue = turn.catch(() => undefined);
      return turn;
    },
  };
  Object.defineProperty(navigator, 'locks', { value: locks, configurable: true });
}

let stop = () => {};

/** Starts the session the way the app does, with a session already in the browser or not. */
function startWith(session?: StoredSession) {
  if (session) keepInBrowser(session);
  stop = startSession();
}

function secondsFromNow(seconds: number) {
  vi.setSystemTime(Date.now() + seconds * 1000);
}

/** Runs what is waiting: timers that are due and the promises they started. */
function settle() {
  return vi.advanceTimersByTimeAsync(0);
}

/** What a request does: wait for a renewal if one is due, then take the token. */
async function tokenForRequest() {
  await renewIfDue();
  return getAccessToken();
}

function currentStatus() {
  return renderHook(useSession).result.current;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW_MS);
  installLocks();
});

afterEach(() => {
  stop();
  stop = () => {};
  Reflect.deleteProperty(navigator, 'locks');
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('signing in with Supabase', () => {
  it('keeps the session in the browser and gives out its token', async () => {
    const server = stubServer({
      [CONFIG]: () => json(SUPABASE_CONFIG),
      [PASSWORD_GRANT]: () => json(grant('first')),
    });
    startWith();

    await signIn('maya@acme.com', 'a password');

    expect(server.called(PASSWORD_GRANT)[0]).toMatchObject({
      headers: { apikey: 'a-key' },
      body: { email: 'maya@acme.com', password: 'a password' },
    });
    expect(stored()).toEqual({
      access_token: 'access-first',
      refresh_token: 'refresh-first',
      expires_at: nowSeconds() + HOUR,
    });
    expect(currentStatus()).toBe('signed-in');
    await expect(tokenForRequest()).resolves.toBe('access-first');
  });

  it.each([400, 401])('says the email and password do not match on a %i', async (status) => {
    stubServer({
      [CONFIG]: () => json(SUPABASE_CONFIG),
      [PASSWORD_GRANT]: () => json({ error: 'invalid_grant' }, status),
    });
    startWith();

    await expect(signIn('maya@acme.com', 'wrong')).rejects.toThrow(MISMATCH);

    expect(stored()).toBeNull();
    expect(currentStatus()).toBe('signed-out');
  });

  it.each([
    ['cannot be connected to', () => unreachable()],
    ['is down', () => json({ msg: 'Bad gateway' }, 502)],
  ])('says the service cannot be reached when it %s', async (_case, answer) => {
    stubServer({ [CONFIG]: () => json(SUPABASE_CONFIG), [PASSWORD_GRANT]: answer });
    startWith();

    await expect(signIn('maya@acme.com', 'a password')).rejects.toThrow(UNREACHABLE);
  });

  it('says the same when Accountable cannot say how to sign in', async () => {
    stubServer({ [CONFIG]: () => unreachable() });
    startWith();

    await expect(signIn('maya@acme.com', 'a password')).rejects.toThrow(UNREACHABLE);
  });

  it.each([
    ['too many tries', () => json({ error: 'over_request_rate_limit' }, 429)],
    ['no session in the answer', () => json({ user: {} })],
  ])('gives a plain message for %s', async (_case, answer) => {
    stubServer({ [CONFIG]: () => json(SUPABASE_CONFIG), [PASSWORD_GRANT]: answer });
    startWith();

    await expect(signIn('maya@acme.com', 'a password')).rejects.toThrow(
      'Something went wrong. Try again.',
    );
    expect(stored()).toBeNull();
  });
});

describe('signing in, in test mode', () => {
  it('signs in through the backend, and never calls Supabase', async () => {
    const server = stubServer({
      [CONFIG]: () => json(TEST_CONFIG),
      [TEST_SIGN_IN]: () => json({ access_token: 'access-test', expires_in: HOUR }),
    });
    startWith();

    await signIn('test@accountable.test', 'test');

    expect(server.called(TEST_SIGN_IN)[0].body).toEqual({
      email: 'test@accountable.test',
      password: 'test',
    });
    expect(server.calls.every(({ key }) => key.includes(' /api/'))).toBe(true);
    expect(stored()).toEqual({ access_token: 'access-test', expires_at: nowSeconds() + HOUR });
    await expect(tokenForRequest()).resolves.toBe('access-test');
  });

  it('says the email and password do not match when the backend refuses them', async () => {
    stubServer({
      [CONFIG]: () => json(TEST_CONFIG),
      [TEST_SIGN_IN]: () => json({ detail: "That email and password don't match." }, 401),
    });
    startWith();

    await expect(signIn('test@accountable.test', 'nope')).rejects.toThrow(MISMATCH);
  });

  it('ends when the token runs out, since there is nothing to renew it with', async () => {
    stubServer({
      [CONFIG]: () => json(TEST_CONFIG),
      [TEST_SIGN_IN]: () => json({ access_token: 'access-test', expires_in: HOUR }),
    });
    startWith();
    await signIn('test@accountable.test', 'test');

    await vi.advanceTimersByTimeAsync((HOUR - 1) * 1000);
    expect(currentStatus()).toBe('signed-in');
    await vi.advanceTimersByTimeAsync(1000);

    expect(currentStatus()).toBe('signed-out');
    expect(stored()).toBeNull();
  });
});

describe('starting up', () => {
  it('is loading until it has looked at the browser, then signed out with nothing kept', () => {
    const { result } = renderHook(useSession);
    expect(result.current).toBe('loading');

    act(() => startWith());

    expect(result.current).toBe('signed-out');
  });

  it('is signed in at once with a session that still has time', async () => {
    stubServer({});
    startWith({
      access_token: 'access-kept',
      refresh_token: 'refresh-kept',
      expires_at: nowSeconds() + HOUR,
    });

    expect(currentStatus()).toBe('signed-in');
    await expect(tokenForRequest()).resolves.toBe('access-kept');
  });

  it('renews a session that ran out while the app was closed, and stays loading until it has', async () => {
    let answer!: (response: Response) => void;
    const server = stubServer({
      [CONFIG]: () => json(SUPABASE_CONFIG),
      [REFRESH_GRANT]: () => new Promise<Response>((resolve) => (answer = resolve)),
    });
    const { result } = renderHook(useSession);

    act(() =>
      startWith({
        access_token: 'access-old',
        refresh_token: 'refresh-old',
        expires_at: nowSeconds() - 10,
      }),
    );
    await settle();
    expect(result.current).toBe('loading');
    await act(async () => {
      answer(json(grant('new')));
      await settle();
    });

    expect(server.called(REFRESH_GRANT)[0]).toMatchObject({
      headers: { apikey: 'a-key' },
      body: { refresh_token: 'refresh-old' },
    });
    expect(result.current).toBe('signed-in');
    expect(stored()?.access_token).toBe('access-new');
  });

  it('is signed out for a stored session that cannot be read', () => {
    localStorage.setItem(SESSION_STORAGE_KEY, 'not json');

    startWith();

    expect(currentStatus()).toBe('signed-out');
  });

  it('is signed out for a test session that ran out while the app was closed', async () => {
    stubServer({});
    startWith({ access_token: 'access-test', expires_at: nowSeconds() - 1 });
    await settle();

    expect(currentStatus()).toBe('signed-out');
    expect(stored()).toBeNull();
  });
});

describe('renewing', () => {
  async function signedInWithSupabase() {
    const server = stubServer({
      [CONFIG]: () => json(SUPABASE_CONFIG),
      [PASSWORD_GRANT]: () => json(grant('first')),
      [REFRESH_GRANT]: () => json(grant('second')),
    });
    startWith();
    await signIn('maya@acme.com', 'a password');
    return server;
  }

  it('happens shortly before the token runs out, not before', async () => {
    const server = await signedInWithSupabase();

    await vi.advanceTimersByTimeAsync((HOUR - 61) * 1000);
    expect(server.called(REFRESH_GRANT)).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(1000);

    expect(server.called(REFRESH_GRANT)[0].body).toEqual({ refresh_token: 'refresh-first' });
    expect(stored()?.access_token).toBe('access-second');
    expect(currentStatus()).toBe('signed-in');
  });

  it('keeps going, so the session lasts as long as it is used', async () => {
    const server = await signedInWithSupabase();

    await vi.advanceTimersByTimeAsync((2 * HOUR - 100) * 1000);

    expect(server.called(REFRESH_GRANT).length).toBeGreaterThanOrEqual(2);
  });

  it('happens before a request when the token ran out while the computer slept', async () => {
    const server = await signedInWithSupabase();
    secondsFromNow(HOUR + 5);

    await expect(tokenForRequest()).resolves.toBe('access-second');

    expect(server.called(REFRESH_GRANT)).toHaveLength(1);
  });

  it('is done once when two requests need it at the same time', async () => {
    const server = await signedInWithSupabase();
    secondsFromNow(HOUR - 30);

    const tokens = await Promise.all([tokenForRequest(), tokenForRequest()]);

    expect(tokens).toEqual(['access-second', 'access-second']);
    expect(server.called(REFRESH_GRANT)).toHaveLength(1);
  });

  it('uses the session another tab renewed meanwhile, instead of using the refresh token again', async () => {
    const server = await signedInWithSupabase();
    secondsFromNow(HOUR - 30);
    let finishOtherTabsTurn!: () => void;
    const otherTabsTurn = navigator.locks.request(
      'accountable-session-renewal',
      () => new Promise<void>((resolve) => (finishOtherTabsTurn = resolve)),
    );
    await settle();

    const token = tokenForRequest();
    await settle();
    keepInBrowser({
      access_token: 'access-from-other-tab',
      refresh_token: 'refresh-from-other-tab',
      expires_at: nowSeconds() + HOUR,
    });
    finishOtherTabsTurn();
    await otherTabsTurn;

    await expect(token).resolves.toBe('access-from-other-tab');
    expect(server.called(REFRESH_GRANT)).toHaveLength(0);
  });

  it('ends when another tab signed out while this one waited its turn', async () => {
    const server = await signedInWithSupabase();
    secondsFromNow(HOUR - 30);
    let finishOtherTabsTurn!: () => void;
    const otherTabsTurn = navigator.locks.request(
      'accountable-session-renewal',
      () => new Promise<void>((resolve) => (finishOtherTabsTurn = resolve)),
    );
    await settle();

    const token = tokenForRequest();
    await settle();
    localStorage.removeItem(SESSION_STORAGE_KEY);
    finishOtherTabsTurn();
    await otherTabsTurn;

    await expect(token).resolves.toBeNull();
    expect(currentStatus()).toBe('signed-out');
    expect(server.called(REFRESH_GRANT)).toHaveLength(0);
  });

  it('signs out when Supabase refuses the renewal, for example for a removed person', async () => {
    stubServer({
      [CONFIG]: () => json(SUPABASE_CONFIG),
      [PASSWORD_GRANT]: () => json(grant('first')),
      [REFRESH_GRANT]: () => json({ error: 'invalid_grant' }, 400),
    });
    startWith();
    await signIn('maya@acme.com', 'a password');

    await vi.advanceTimersByTimeAsync(HOUR * 1000);

    expect(currentStatus()).toBe('signed-out');
    expect(stored()).toBeNull();
    await expect(tokenForRequest()).resolves.toBeNull();
  });

  it('tries again soon after a dropped connection, and keeps the session that still works', async () => {
    let connected = false;
    const server = stubServer({
      [CONFIG]: () => json(SUPABASE_CONFIG),
      [PASSWORD_GRANT]: () => json(grant('first')),
      [REFRESH_GRANT]: () => (connected ? json(grant('second')) : unreachable()),
    });
    startWith();
    await signIn('maya@acme.com', 'a password');

    await vi.advanceTimersByTimeAsync((HOUR - 60) * 1000);
    expect(currentStatus()).toBe('signed-in');
    connected = true;
    await vi.advanceTimersByTimeAsync(30_000);

    expect(server.called(REFRESH_GRANT)).toHaveLength(2);
    expect(stored()?.access_token).toBe('access-second');
  });

  it('leaves the next try to the timer, so requests in between do not each try and wait', async () => {
    const server = stubServer({
      [CONFIG]: () => json(SUPABASE_CONFIG),
      [PASSWORD_GRANT]: () => json(grant('first')),
      [REFRESH_GRANT]: () => unreachable(),
    });
    startWith();
    await signIn('maya@acme.com', 'a password');
    await vi.advanceTimersByTimeAsync((HOUR - 60) * 1000); // the renewal fails
    expect(server.called(REFRESH_GRANT)).toHaveLength(1);

    await expect(tokenForRequest()).resolves.toBe('access-first');
    await vi.advanceTimersByTimeAsync(10_000);
    await expect(tokenForRequest()).resolves.toBe('access-first');
    expect(server.called(REFRESH_GRANT)).toHaveLength(1);

    await vi.advanceTimersByTimeAsync(20_000); // the 30 seconds are up
    expect(server.called(REFRESH_GRANT)).toHaveLength(2);
  });

  it('signs out when it cannot be done and the token has run out', async () => {
    stubServer({
      [CONFIG]: () => json(SUPABASE_CONFIG),
      [PASSWORD_GRANT]: () => json(grant('first', 90)),
      [REFRESH_GRANT]: () => unreachable(),
    });
    startWith();
    await signIn('maya@acme.com', 'a password');

    await vi.advanceTimersByTimeAsync(30_000); // the renewal fails, the token has 60 s left
    expect(currentStatus()).toBe('signed-in');
    await vi.advanceTimersByTimeAsync(60_000);

    expect(currentStatus()).toBe('signed-out');
  });
});

describe('signing out', () => {
  it('clears the browser and ends the session in this browser only', async () => {
    const server = stubServer({
      [CONFIG]: () => json(SUPABASE_CONFIG),
      [PASSWORD_GRANT]: () => json(grant('first')),
      [LOGOUT]: () => new Response(null, { status: 204 }),
    });
    startWith();
    await signIn('maya@acme.com', 'a password');

    await signOut();

    expect(stored()).toBeNull();
    expect(currentStatus()).toBe('signed-out');
    expect(server.called(LOGOUT)[0].headers).toMatchObject({
      apikey: 'a-key',
      Authorization: 'Bearer access-first',
    });
    await expect(tokenForRequest()).resolves.toBeNull();
  });

  it('is signed out even when Supabase cannot be reached', async () => {
    stubServer({
      [CONFIG]: () => json(SUPABASE_CONFIG),
      [PASSWORD_GRANT]: () => json(grant('first')),
      [LOGOUT]: () => unreachable(),
    });
    startWith();
    await signIn('maya@acme.com', 'a password');

    await expect(signOut()).resolves.toBeUndefined();

    expect(stored()).toBeNull();
    expect(currentStatus()).toBe('signed-out');
  });

  it('does not call Supabase in test mode', async () => {
    const server = stubServer({
      [CONFIG]: () => json(TEST_CONFIG),
      [TEST_SIGN_IN]: () => json({ access_token: 'access-test', expires_in: HOUR }),
    });
    startWith();
    await signIn('test@accountable.test', 'test');
    server.calls.length = 0;

    await signOut();

    expect(server.calls).toEqual([]);
    expect(currentStatus()).toBe('signed-out');
  });

  it('is what ending the session does, without asking Supabase', async () => {
    const server = stubServer({
      [CONFIG]: () => json(SUPABASE_CONFIG),
      [PASSWORD_GRANT]: () => json(grant('first')),
    });
    startWith();
    await signIn('maya@acme.com', 'a password');
    server.calls.length = 0;

    endSession();

    expect(stored()).toBeNull();
    expect(currentStatus()).toBe('signed-out');
    expect(server.calls).toEqual([]);
  });
});

describe('other tabs', () => {
  const FROM_OTHER_TAB = {
    access_token: 'access-other',
    refresh_token: 'refresh-other',
    expires_at: nowSeconds() + HOUR,
  };

  it('signs this one out when another tab signs out', async () => {
    stubServer({});
    startWith({ ...FROM_OTHER_TAB, expires_at: nowSeconds() + HOUR });
    expect(currentStatus()).toBe('signed-in');

    act(() => changeInAnotherTab(null));

    expect(currentStatus()).toBe('signed-out');
    await expect(tokenForRequest()).resolves.toBeNull();
  });

  it('signs this one in when another tab signs in', async () => {
    startWith();

    act(() => changeInAnotherTab({ ...FROM_OTHER_TAB, expires_at: nowSeconds() + HOUR }));

    expect(currentStatus()).toBe('signed-in');
    await expect(tokenForRequest()).resolves.toBe('access-other');
  });

  it('ignores changes to other things in storage', () => {
    startWith();

    act(() => {
      window.dispatchEvent(new StorageEvent('storage', { key: 'accountable-theme' }));
    });

    expect(currentStatus()).toBe('signed-out');
  });
});

describe('useSession', () => {
  it('follows signing in and out', async () => {
    stubServer({
      [CONFIG]: () => json(TEST_CONFIG),
      [TEST_SIGN_IN]: () => json({ access_token: 'access-test', expires_in: HOUR }),
    });
    const { result } = renderHook(useSession);
    act(() => startWith());
    expect(result.current).toBe('signed-out');

    await act(() => signIn('test@accountable.test', 'test'));
    expect(result.current).toBe('signed-in');

    await act(() => signOut());
    expect(result.current).toBe('signed-out');
  });
});
