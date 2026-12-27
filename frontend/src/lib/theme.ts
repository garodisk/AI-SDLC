// The colour theme. Two things are kept apart: the choice a person makes (light, dark or
// system), and the mode now showing (light or dark). The mode is the `data-theme` attribute on
// <html>, which picks the set of colour tokens in styles/tokens.css. System has no mode of its
// own: it shows whichever one the device is set to, and follows the device while the app is
// open. The last choice is also kept in the browser so the page paints in it at once; the
// backend's stored choice is the source of truth (api/settings.ts).
import { useSyncExternalStore } from 'react';

export type ThemeChoice = 'light' | 'dark' | 'system';
export type ThemeMode = 'light' | 'dark';

/** The inline script in index.html reads this key too, before React loads. */
export const THEME_CACHE_KEY = 'accountable-theme';

const DEVICE_IS_DARK = '(prefers-color-scheme: dark)';

export function isThemeChoice(value: unknown): value is ThemeChoice {
  return value === 'light' || value === 'dark' || value === 'system';
}

/** The cached choice, or null when there is none (or the browser blocks storage). */
export function cachedChoice(): ThemeChoice | null {
  try {
    const cached = localStorage.getItem(THEME_CACHE_KEY);
    return isThemeChoice(cached) ? cached : null;
  } catch {
    return null; // storage blocked: the backend still has the choice
  }
}

function cacheChoice(choice: ThemeChoice) {
  try {
    localStorage.setItem(THEME_CACHE_KEY, choice);
  } catch {
    // storage blocked: the backend still has the choice
  }
}

/** Calls `show` with the device's mode now, and again each time the device changes it. */
function followDevice(show: (mode: ThemeMode) => void): () => void {
  let query: MediaQueryList;
  try {
    query = window.matchMedia(DEVICE_IS_DARK);
  } catch {
    show('light'); // no way to ask the device
    return () => {};
  }
  const update = () => show(query.matches ? 'dark' : 'light');
  update();
  query.addEventListener('change', update);
  return () => query.removeEventListener('change', update);
}

function showMode(mode: ThemeMode) {
  document.documentElement.dataset.theme = mode;
}

/** The mode now showing. */
export function getMode(): ThemeMode {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
}

// With no choice cached, the device's setting applies until the backend answers.
let choice: ThemeChoice = 'system';
let stopFollowingDevice: () => void = () => {};
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function applyChoice(next: ThemeChoice) {
  stopFollowingDevice();
  choice = next;
  if (next === 'system') {
    stopFollowingDevice = followDevice(showMode);
  } else {
    stopFollowingDevice = () => {};
    showMode(next);
  }
  listeners.forEach((listener) => listener());
}

/** The choice now in force. */
export function getChoice(): ThemeChoice {
  return choice;
}

/** Applies `next` to the page and remembers it for the next first paint. */
export function setChoice(next: ThemeChoice) {
  applyChoice(next);
  cacheChoice(next);
}

/** Starts the page in the cached choice. */
export function initTheme() {
  applyChoice(cachedChoice() ?? 'system');
}

/** The choice now in force, as a React value. */
export function useThemeChoice(): ThemeChoice {
  return useSyncExternalStore(subscribe, getChoice);
}
