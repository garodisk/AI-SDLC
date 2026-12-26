// The colour mode, light or dark. It's the `data-theme` attribute on <html>, which picks the
// set of colour tokens in styles/tokens.css. The last mode is also kept in the browser so the
// page paints in it at once; the backend's stored mode is the source of truth (api/settings.ts).
import { useSyncExternalStore } from 'react';

export type Theme = 'light' | 'dark';

export const DEFAULT_THEME: Theme = 'light';

/** The inline script in index.html reads this key too, before React loads. */
export const THEME_CACHE_KEY = 'accountable-theme';

export function isTheme(value: unknown): value is Theme {
  return value === 'light' || value === 'dark';
}

export function otherTheme(theme: Theme): Theme {
  return theme === 'dark' ? 'light' : 'dark';
}

/** The cached mode, or the default when there is none. */
export function cachedTheme(): Theme {
  try {
    const cached = localStorage.getItem(THEME_CACHE_KEY);
    return isTheme(cached) ? cached : DEFAULT_THEME;
  } catch {
    return DEFAULT_THEME; // storage blocked: the backend still has the choice
  }
}

function cacheTheme(theme: Theme) {
  try {
    localStorage.setItem(THEME_CACHE_KEY, theme);
  } catch {
    // storage blocked: the backend still has the choice
  }
}

/** The mode now showing. */
export function getTheme(): Theme {
  const applied = document.documentElement.dataset.theme;
  return isTheme(applied) ? applied : DEFAULT_THEME;
}

const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Shows `theme` on the page and remembers it for the next first paint. */
export function setTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  cacheTheme(theme);
  listeners.forEach((listener) => listener());
}

/** Starts the page in the cached mode. */
export function initTheme() {
  setTheme(cachedTheme());
}

/** The mode now showing, as a React value. */
export function useTheme(): Theme {
  return useSyncExternalStore(subscribe, getTheme);
}
