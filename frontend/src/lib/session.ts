// The signed-in session. The browser keeps it in localStorage so a refresh, or closing and
// reopening Chrome, doesn't sign anyone out, and renews it before the access token runs out.
// Supabase mode talks to Supabase Auth with fetch; test mode signs in through the backend.
// Nothing here logs or exposes a key or a password.
import { useSyncExternalStore } from 'react';
import type { components } from '../api/schema';

type ClientConfig = components['schemas']['ClientConfig'];

export type SessionStatus = 'loading' | 'signed-out' | 'signed-in';

/**
 * What the browser keeps. `expires_at` is Unix time in seconds, as Supabase gives it.
 * A test-mode session has no `refresh_token`, so it can't be renewed and ends when it runs out.
 */
export type StoredSession = {
  access_token: string;
  refresh_token?: string;
  expires_at: number;
};

export const SESSION_STORAGE_KEY = 'accountable-session';

const LOCK_NAME = 'accountable-session-renewal';
const RENEW_BEFORE_SECONDS = 60;
const RETRY_AFTER_SECONDS = 30;

export const MISMATCH_MESSAGE = "That email and password don't match.";
export const UNREACHABLE_MESSAGE =
  "Couldn't reach the sign-in service. Check your internet connection and try again.";
const FAILED_MESSAGE = 'Something went wrong. Try again.';

/** A sign-in that failed. The message is the one to show. */
export class SignInError extends Error {}

let status: SessionStatus = 'loading';
let current: StoredSession | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
let renewing: Promise<void> | null = null;
let retryAt = 0; // Unix seconds: after a failed renewal, requests leave the next try to the timer
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function setStatus(next: SessionStatus) {
  if (status === next) return;
  status = next;
  listeners.forEach((listener) => listener());
}

/** Whether someone is signed in, or is still being found out. */
export function useSession(): SessionStatus {
  return useSyncExternalStore(subscribe, () => status);
}

function nowSeconds() {
  return Date.now() / 1000;
}

function renewalTime(session: StoredSession) {
  return session.refresh_token ? session.expires_at - RENEW_BEFORE_SECONDS : session.expires_at;
}

function isDue(session: StoredSession) {
  return nowSeconds() >= renewalTime(session);
}

// ---------- The browser's copy ----------

function parseSession(value: unknown): StoredSession | null {
  if (typeof value !== 'object' || value === null) return null;
  const { access_token, refresh_token, expires_at } = value as Record<string, unknown>;
  if (typeof access_token !== 'string' || typeof expires_at !== 'number') return null;
  return {
    access_token,
    expires_at,
    ...(typeof refresh_token === 'string' ? { refresh_token } : {}),
  };
}

function readStored(): StoredSession | null {
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY);
    return raw ? parseSession(JSON.parse(raw)) : null;
  } catch {
    return null; // blocked or damaged: treated as no session
  }
}

function writeStored(session: StoredSession) {
  try {
    localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
  } catch {
    // storage blocked: the session lasts until the page closes
  }
}

function clearStored() {
  try {
    localStorage.removeItem(SESSION_STORAGE_KEY);
  } catch {
    // storage blocked: nothing was kept
  }
}

// ---------- The session in memory ----------

function renewIn(seconds: number) {
  clearTimeout(timer);
  timer = setTimeout(() => void renew(), Math.max(0, seconds) * 1000);
}

function adopt(session: StoredSession) {
  current = session;
  retryAt = 0;
  setStatus('signed-in');
  renewIn(renewalTime(session) - nowSeconds());
}

function keep(session: StoredSession) {
  writeStored(session);
  adopt(session);
}

function forget() {
  clearTimeout(timer);
  current = null;
  retryAt = 0;
  setStatus('signed-out');
}

/** Ends the session in this browser, at once and without asking Supabase. */
export function endSession() {
  clearStored();
  forget();
}

// ---------- Renewing ----------

async function withLock(task: () => Promise<void>) {
  if ('locks' in navigator) await navigator.locks.request(LOCK_NAME, task);
  else await task();
}

/**
 * Renews the session under a browser lock, so tabs take turns. The stored session is read again
 * once the lock is ours, because another tab may have renewed or signed out while we waited.
 */
function renew(): Promise<void> {
  renewing ??= withLock(renewFromStored).finally(() => {
    renewing = null;
  });
  return renewing;
}

async function renewFromStored() {
  const stored = readStored();
  if (!stored) return forget(); // signed out in another tab
  if (!isDue(stored)) return adopt(stored); // renewed in another tab
  if (!stored.refresh_token) return endSession(); // a test-mode session has run out
  const outcome = await requestRenewal(stored.refresh_token);
  if (outcome === 'rejected') return endSession();
  if (outcome === 'unavailable') return retryOrEnd(stored);
  keep(outcome);
}

/** A blip in the connection shouldn't end a session that still works: try again soon. */
function retryOrEnd(stored: StoredSession) {
  if (stored.expires_at <= nowSeconds()) return endSession();
  current = stored;
  retryAt = nowSeconds() + RETRY_AFTER_SECONDS;
  setStatus('signed-in');
  renewIn(RETRY_AFTER_SECONDS);
}

type Renewal = StoredSession | 'rejected' | 'unavailable';

async function requestRenewal(refreshToken: string): Promise<Renewal> {
  let config: ClientConfig;
  try {
    config = await fetchConfig();
  } catch {
    return 'unavailable';
  }
  if (config.mode !== 'supabase') return 'rejected';
  let response: Response;
  try {
    response = await supabaseRequest(config, '/token?grant_type=refresh_token', {
      refresh_token: refreshToken,
    });
  } catch {
    return 'unavailable';
  }
  if (isTemporaryFailure(response)) return 'unavailable';
  const session = response.ok ? parseGrant(await response.json().catch(() => null)) : null;
  return session ?? 'rejected';
}

function isTemporaryFailure(response: Response) {
  return response.status >= 500 || response.status === 429;
}

/** Finds out whether someone is already signed in. The app calls it once; it returns what stops it. */
export function startSession(): () => void {
  window.addEventListener('storage', onStorageChange);
  const stored = readStored();
  if (!stored) {
    forget();
  } else if (isDue(stored)) {
    current = null;
    setStatus('loading');
    void renew();
  } else {
    adopt(stored);
  }
  return () => {
    window.removeEventListener('storage', onStorageChange);
    clearTimeout(timer);
    current = null;
    retryAt = 0;
    setStatus('loading');
  };
}

/** Another tab signed in, renewed or signed out. */
function onStorageChange(event: StorageEvent) {
  if (event.key !== null && event.key !== SESSION_STORAGE_KEY) return;
  const stored = readStored();
  if (stored) adopt(stored);
  else forget();
}

/**
 * Starts renewing the session if its token is about to run out, which a timer does too, except
 * after the computer slept. Returns the renewal to wait for, or null when there's nothing to do,
 * so a request that needs no wait isn't delayed. After a renewal failed, the timer tries again
 * every 30 seconds, so requests don't each try and wait while the token still works.
 */
export function renewIfDue(): Promise<void> | null {
  if (!current || !isDue(current)) return null;
  const waitingToRetry = nowSeconds() < retryAt && nowSeconds() < current.expires_at;
  return waitingToRetry ? null : renew();
}

/** The token to send with a request, once `renewIfDue` is done. */
export function getAccessToken(): string | null {
  return current?.access_token ?? null;
}

// ---------- Signing in and out ----------

async function fetchConfig(): Promise<ClientConfig> {
  const response = await fetch('/api/config');
  if (!response.ok) throw new Error('No config');
  return (await response.json()) as ClientConfig;
}

function supabaseRequest(
  config: ClientConfig,
  path: string,
  body?: unknown,
  accessToken?: string,
): Promise<Response> {
  const base = (config.supabase_url ?? '').replace(/\/+$/, '');
  return fetch(`${base}/auth/v1${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: config.publishable_key ?? '',
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

/** The session in a token answer: Supabase's, or the backend's in test mode. */
function parseGrant(payload: unknown): StoredSession | null {
  if (typeof payload !== 'object' || payload === null) return null;
  const { access_token, refresh_token, expires_in, expires_at } = payload as Record<
    string,
    unknown
  >;
  if (typeof access_token !== 'string') return null;
  const expiry =
    typeof expires_at === 'number'
      ? expires_at
      : typeof expires_in === 'number'
        ? Math.floor(nowSeconds() + expires_in)
        : null;
  if (expiry === null) return null;
  return {
    access_token,
    expires_at: expiry,
    ...(typeof refresh_token === 'string' ? { refresh_token } : {}),
  };
}

function requestSignIn(config: ClientConfig, email: string, password: string): Promise<Response> {
  if (config.mode === 'test') {
    return fetch('/api/test-sign-in', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
  }
  return supabaseRequest(config, '/token?grant_type=password', { email, password });
}

function failureOf(response: Response): SignInError {
  if (response.status === 400 || response.status === 401) return new SignInError(MISMATCH_MESSAGE);
  if (response.status >= 500) return new SignInError(UNREACHABLE_MESSAGE);
  return new SignInError(FAILED_MESSAGE);
}

/** Signs in and keeps the session. Rejects with a `SignInError` that holds the message to show. */
export async function signIn(email: string, password: string): Promise<void> {
  let response: Response;
  let config: ClientConfig;
  try {
    config = await fetchConfig();
    response = await requestSignIn(config, email, password);
  } catch {
    throw new SignInError(UNREACHABLE_MESSAGE);
  }
  if (!response.ok) throw failureOf(response);
  const session = parseGrant(await response.json().catch(() => null));
  if (!session) throw new SignInError(FAILED_MESSAGE);
  keep(session);
}

/** Signs out of this browser's session only, then tells Supabase it's over. */
export async function signOut(): Promise<void> {
  const accessToken = current?.refresh_token ? current.access_token : null;
  endSession();
  if (!accessToken) return;
  try {
    const config = await fetchConfig();
    await supabaseRequest(config, '/logout?scope=local', undefined, accessToken);
  } catch {
    // The session is already gone here, and its token runs out by itself.
  }
}
