import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  cachedTheme,
  getTheme,
  initTheme,
  otherTheme,
  setTheme,
  THEME_CACHE_KEY,
  useTheme,
} from './theme';

function blockStorage() {
  const blocked = () => {
    throw new DOMException('Storage is blocked', 'SecurityError');
  };
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(blocked);
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(blocked);
}

afterEach(() => vi.restoreAllMocks());

describe('the starting mode', () => {
  it('is light when nothing is cached', () => {
    expect(cachedTheme()).toBe('light');
  });

  it('is the cached mode', () => {
    localStorage.setItem(THEME_CACHE_KEY, 'dark');
    expect(cachedTheme()).toBe('dark');
  });

  it('is light when the cache holds something that is not a mode', () => {
    localStorage.setItem(THEME_CACHE_KEY, 'purple');
    expect(cachedTheme()).toBe('light');
  });

  it('is light when the browser blocks storage', () => {
    blockStorage();
    expect(cachedTheme()).toBe('light');
  });

  it('is applied to the page by initTheme', () => {
    localStorage.setItem(THEME_CACHE_KEY, 'dark');
    initTheme();
    expect(document.documentElement).toHaveAttribute('data-theme', 'dark');
  });

  it('is light on the page when nothing is cached', () => {
    initTheme();
    expect(document.documentElement).toHaveAttribute('data-theme', 'light');
  });
});

describe('switching', () => {
  it('puts the mode on the page as data-theme on <html>', () => {
    setTheme('dark');
    expect(document.documentElement).toHaveAttribute('data-theme', 'dark');
    expect(getTheme()).toBe('dark');

    setTheme('light');
    expect(document.documentElement).toHaveAttribute('data-theme', 'light');
    expect(getTheme()).toBe('light');
  });

  it('remembers the mode for the next first paint', () => {
    setTheme('dark');
    expect(cachedTheme()).toBe('dark');
    setTheme('light');
    expect(cachedTheme()).toBe('light');
  });

  it('still switches when the browser blocks storage', () => {
    blockStorage();
    setTheme('dark');
    expect(getTheme()).toBe('dark');
  });

  it('swaps one mode for the other', () => {
    expect(otherTheme('light')).toBe('dark');
    expect(otherTheme('dark')).toBe('light');
  });

  it('reads as light until a mode is set', () => {
    expect(getTheme()).toBe('light');
  });

  it('shows up in React as the mode changes', () => {
    const { result } = renderHook(useTheme);
    expect(result.current).toBe('light');

    act(() => setTheme('dark'));
    expect(result.current).toBe('dark');

    act(() => setTheme(otherTheme(result.current)));
    expect(result.current).toBe('light');
  });
});
