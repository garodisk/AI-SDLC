import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';
import { initTheme } from './lib/theme';

afterEach(() => {
  cleanup();
  // The theme is page-wide state, so each test starts as the app does with nothing remembered.
  localStorage.clear();
  delete document.documentElement.dataset.theme;
  resetDevice();
  initTheme();
});

// jsdom lacks a few browser APIs that Radix and cmdk use.
class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}
globalThis.ResizeObserver ??= ResizeObserverStub as unknown as typeof ResizeObserver;
Element.prototype.scrollIntoView ??= function scrollIntoView() {};
Element.prototype.hasPointerCapture ??= () => false;
Element.prototype.releasePointerCapture ??= () => {};

// jsdom has no `matchMedia` either. This one stands in for the device's light or dark setting,
// which starts light. A test changes it with `setDeviceDark`, and everything listening to the
// query hears about it, as in a browser.
const DEVICE_IS_DARK = '(prefers-color-scheme: dark)';
let deviceIsDark = false;
const changeListeners = new Set<(event: MediaQueryListEvent) => void>();

/** Sets the device to dark or light, and tells whatever is listening for the change. */
export function setDeviceDark(dark: boolean) {
  deviceIsDark = dark;
  const event = { matches: dark, media: DEVICE_IS_DARK } as MediaQueryListEvent;
  [...changeListeners].forEach((listener) => listener(event));
}

function resetDevice() {
  deviceIsDark = false;
  changeListeners.clear();
}

window.matchMedia = (query: string) =>
  ({
    media: query,
    get matches() {
      return query === DEVICE_IS_DARK && deviceIsDark;
    },
    addEventListener(type: string, listener: (event: MediaQueryListEvent) => void) {
      if (type === 'change') changeListeners.add(listener);
    },
    removeEventListener(type: string, listener: (event: MediaQueryListEvent) => void) {
      if (type === 'change') changeListeners.delete(listener);
    },
  }) as unknown as MediaQueryList;
