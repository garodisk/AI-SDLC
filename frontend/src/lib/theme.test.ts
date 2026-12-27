import { act, renderHook } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { setDeviceDark } from '../test-setup';
import {
  cachedChoice,
  getChoice,
  getMode,
  initTheme,
  setChoice,
  THEME_CACHE_KEY,
  useThemeChoice,
  type ThemeChoice,
} from './theme';

function blockStorage() {
  const blocked = () => {
    throw new DOMException('Storage is blocked', 'SecurityError');
  };
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(blocked);
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(blocked);
}

afterEach(() => vi.restoreAllMocks());

describe('the cached choice', () => {
  it('is nothing when none is cached', () => {
    expect(cachedChoice()).toBeNull();
  });

  it.each<ThemeChoice>(['light', 'dark', 'system'])('is %s when that is cached', (choice) => {
    localStorage.setItem(THEME_CACHE_KEY, choice);
    expect(cachedChoice()).toBe(choice);
  });

  it('is nothing when the cache holds something that is not a choice', () => {
    localStorage.setItem(THEME_CACHE_KEY, 'purple');
    expect(cachedChoice()).toBeNull();
  });

  it('is nothing when the browser blocks storage', () => {
    blockStorage();
    expect(cachedChoice()).toBeNull();
  });
});

describe('the first paint', () => {
  it.each<ThemeChoice>(['light', 'dark'])('is the cached %s', (choice) => {
    localStorage.setItem(THEME_CACHE_KEY, choice);

    initTheme();

    expect(getChoice()).toBe(choice);
    expect(document.documentElement).toHaveAttribute('data-theme', choice);
  });

  it('follows the device when System is cached', () => {
    localStorage.setItem(THEME_CACHE_KEY, 'system');
    setDeviceDark(true);

    initTheme();

    expect(getChoice()).toBe('system');
    expect(getMode()).toBe('dark');
  });

  it.each([
    [false, 'light'],
    [true, 'dark'],
  ])("is the device's setting when nothing is cached (dark: %s)", (dark, mode) => {
    setDeviceDark(dark);

    initTheme();

    expect(getChoice()).toBe('system');
    expect(document.documentElement).toHaveAttribute('data-theme', mode);
    expect(localStorage.getItem(THEME_CACHE_KEY)).toBeNull(); // no one has chosen yet
  });

  it('is light when the browser blocks storage and the device is light', () => {
    blockStorage();

    initTheme();

    expect(getMode()).toBe('light');
  });

  it('is light when the device cannot be asked', () => {
    vi.spyOn(window, 'matchMedia').mockImplementation(() => {
      throw new Error('No matchMedia here');
    });

    initTheme();

    expect(getMode()).toBe('light');
  });
});

describe('a choice', () => {
  it.each<ThemeChoice>(['light', 'dark'])(
    'puts %s on the page as data-theme on <html>',
    (choice) => {
      setChoice(choice);

      expect(getChoice()).toBe(choice);
      expect(getMode()).toBe(choice);
      expect(document.documentElement).toHaveAttribute('data-theme', choice);
    },
  );

  it.each<ThemeChoice>(['light', 'dark', 'system'])(
    'is remembered for the next first paint (%s)',
    (choice) => {
      setChoice(choice);

      expect(cachedChoice()).toBe(choice);
    },
  );

  it('is kept apart from the mode showing: System is the choice, and the device gives the mode', () => {
    setDeviceDark(true);

    setChoice('system');

    expect(getChoice()).toBe('system');
    expect(getMode()).toBe('dark');
  });

  it('still applies when the browser blocks storage', () => {
    blockStorage();

    setChoice('dark');

    expect(getChoice()).toBe('dark');
    expect(getMode()).toBe('dark');
  });

  it('shows up in React as the choice changes', () => {
    const { result } = renderHook(useThemeChoice);
    expect(result.current).toBe('system');

    act(() => setChoice('dark'));
    expect(result.current).toBe('dark');

    act(() => setChoice('system'));
    expect(result.current).toBe('system');
  });
});

describe('System', () => {
  it('follows the device as it changes while the app is open', () => {
    setChoice('system');
    expect(getMode()).toBe('light');

    act(() => setDeviceDark(true));
    expect(getMode()).toBe('dark');

    act(() => setDeviceDark(false));
    expect(getMode()).toBe('light');
    expect(getChoice()).toBe('system');
  });

  it.each<'light' | 'dark'>(['light', 'dark'])(
    'stops following the device once %s is chosen',
    (choice) => {
      setChoice('system');

      setChoice(choice);
      act(() => setDeviceDark(choice === 'light'));

      expect(getMode()).toBe(choice);
    },
  );

  it('follows the device again when it is chosen again', () => {
    setChoice('system');
    setChoice('dark');

    setChoice('system');
    act(() => setDeviceDark(true));

    expect(getMode()).toBe('dark');
  });

  it('is already following when the app starts with it cached', () => {
    localStorage.setItem(THEME_CACHE_KEY, 'system');
    initTheme();

    act(() => setDeviceDark(true));

    expect(getMode()).toBe('dark');
  });

  it("does not leave an old choice listening: a device change doesn't undo a fixed choice", () => {
    setChoice('system');
    setChoice('light');
    setChoice('system');
    setChoice('dark');

    act(() => setDeviceDark(false));

    expect(getMode()).toBe('dark');
  });
});

describe('the first-paint script in index.html', () => {
  // The page's own inline script, which runs before React loads.
  const html = readFileSync(path.resolve(__dirname, '../../index.html'), 'utf8');
  const script = /<script>([\s\S]*?)<\/script>/.exec(html)?.[1] ?? '';

  function firstPaint() {
    delete document.documentElement.dataset.theme;
    new Function(script)();
    return document.documentElement.dataset.theme;
  }

  it('finds the script', () => {
    expect(script).toContain(THEME_CACHE_KEY);
  });

  it.each([
    ['dark', false, 'dark'],
    ['dark', true, 'dark'],
    ['light', false, 'light'],
    ['light', true, 'light'],
    ['system', false, 'light'],
    ['system', true, 'dark'],
    [null, false, 'light'],
    [null, true, 'dark'],
  ])('with %s cached and the device dark: %s, paints %s', (cached, deviceDark, painted) => {
    if (cached) localStorage.setItem(THEME_CACHE_KEY, cached);
    setDeviceDark(deviceDark);

    expect(firstPaint()).toBe(painted);
  });

  it("follows the device when the cache holds something that isn't a choice", () => {
    localStorage.setItem(THEME_CACHE_KEY, 'purple');
    setDeviceDark(true);

    expect(firstPaint()).toBe('dark');
  });

  it('follows the device when the browser blocks storage', () => {
    blockStorage();
    setDeviceDark(true);

    expect(firstPaint()).toBe('dark');
  });

  it('paints light, without failing, when storage and the device cannot be read', () => {
    blockStorage();
    vi.spyOn(window, 'matchMedia').mockImplementation(() => {
      throw new Error('No matchMedia here');
    });

    expect(firstPaint()).toBe('light');
  });
});
