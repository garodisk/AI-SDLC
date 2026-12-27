import { act, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { getChoice, getMode, setChoice, THEME_CACHE_KEY, type ThemeChoice } from '../lib/theme';
import { setDeviceDark } from '../test-setup';
import { renderHookWithClient } from '../test/queryHooks';
import { failure, fakeApi } from '../test/render';
import { useSaveTheme, useSettings, useStoredTheme } from './settings';

describe('useSettings', () => {
  it("loads the signed-in person's choice", async () => {
    const calls = fakeApi({ 'GET /api/settings': () => ({ theme: 'dark' }) });
    const { result } = renderHookWithClient(useSettings);

    await waitFor(() => expect(result.current.data).toEqual({ theme: 'dark' }));

    expect(calls).toEqual([{ method: 'GET', path: '/api/settings', body: undefined }]);
  });

  it("reports the server's message when loading fails", async () => {
    fakeApi({ 'GET /api/settings': () => failure(500, 'The server had a problem.') });
    const { result } = renderHookWithClient(useSettings);

    await waitFor(() => expect(result.current.error?.message).toBe('The server had a problem.'));
  });
});

describe('useStoredTheme', () => {
  it('puts the page in the stored choice, over the browser copy', async () => {
    setChoice('light');
    fakeApi({ 'GET /api/settings': () => ({ theme: 'dark' }) });

    renderHookWithClient(useStoredTheme);

    await waitFor(() => expect(getChoice()).toBe('dark'));
    expect(getMode()).toBe('dark');
    expect(localStorage.getItem(THEME_CACHE_KEY)).toBe('dark');
  });

  it('follows the device when the stored choice is System, and keeps following it', async () => {
    setDeviceDark(true);
    setChoice('light');
    fakeApi({ 'GET /api/settings': () => ({ theme: 'system' }) });

    renderHookWithClient(useStoredTheme);

    await waitFor(() => expect(getChoice()).toBe('system'));
    expect(getMode()).toBe('dark');
    act(() => setDeviceDark(false));
    expect(getMode()).toBe('light');
  });

  it('leaves the page as it is when the backend cannot answer', async () => {
    setChoice('dark');
    fakeApi({ 'GET /api/settings': () => failure(500, 'The server had a problem.') });

    const { client } = renderHookWithClient(useStoredTheme);
    await waitFor(() => expect(client.getQueryState(['settings'])?.status).toBe('error'));

    expect(getChoice()).toBe('dark');
    expect(getMode()).toBe('dark');
  });
});

describe('useSaveTheme', () => {
  it.each<ThemeChoice>(['light', 'dark', 'system'])(
    'sends the choice %s to the backend',
    async (choice) => {
      const calls = fakeApi({ 'PUT /api/settings': (body) => body });
      const { result } = renderHookWithClient(useSaveTheme);

      await act(() => result.current.mutateAsync(choice));

      expect(calls).toEqual([{ method: 'PUT', path: '/api/settings', body: { theme: choice } }]);
    },
  );

  it('switches the page at once, before the backend has answered', async () => {
    let answer: (value: unknown) => void = () => {};
    fakeApi({ 'PUT /api/settings': () => new Promise((resolve) => (answer = resolve)) });
    const { result } = renderHookWithClient(useSaveTheme);

    act(() => result.current.mutate('dark'));

    await waitFor(() => expect(getMode()).toBe('dark'));
    expect(getChoice()).toBe('dark');
    expect(localStorage.getItem(THEME_CACHE_KEY)).toBe('dark');
    expect(result.current.isPending).toBe(true);
    await act(async () => answer({ theme: 'dark' }));
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(getMode()).toBe('dark');
  });

  it("applies System at once, as the device's setting", async () => {
    setDeviceDark(true);
    setChoice('light');
    fakeApi({ 'PUT /api/settings': (body) => body });
    const { result } = renderHookWithClient(useSaveTheme);

    await act(() => result.current.mutateAsync('system'));

    expect(getChoice()).toBe('system');
    expect(getMode()).toBe('dark');
  });

  it('keeps the stored choice in step, so a reader of it sees the new one', async () => {
    fakeApi({
      'GET /api/settings': () => ({ theme: 'light' }),
      'PUT /api/settings': (body) => body,
    });
    const { result, client } = renderHookWithClient(() => {
      useSettings();
      return useSaveTheme();
    });
    await waitFor(() => expect(client.getQueryData(['settings'])).toEqual({ theme: 'light' }));

    await act(() => result.current.mutateAsync('dark'));

    expect(client.getQueryData(['settings'])).toEqual({ theme: 'dark' });
  });

  it('puts the old choice back when the save fails: the page, the cache and the stored choice', async () => {
    fakeApi({
      'GET /api/settings': () => ({ theme: 'light' }),
      'PUT /api/settings': () => failure(500, 'The server had a problem.'),
    });
    const { result, client } = renderHookWithClient(() => {
      useStoredTheme();
      return useSaveTheme();
    });
    await waitFor(() => expect(client.getQueryData(['settings'])).toEqual({ theme: 'light' }));

    await act(() => result.current.mutateAsync('dark').catch(() => undefined));

    expect(getChoice()).toBe('light');
    expect(getMode()).toBe('light');
    expect(localStorage.getItem(THEME_CACHE_KEY)).toBe('light');
    expect(client.getQueryData(['settings'])).toEqual({ theme: 'light' });
  });

  it('goes back to following the device when the failed save was from System', async () => {
    setChoice('system');
    setDeviceDark(false);
    fakeApi({ 'PUT /api/settings': () => failure(500, 'The server had a problem.') });
    const { result } = renderHookWithClient(useSaveTheme);

    await act(() => result.current.mutateAsync('dark').catch(() => undefined));
    act(() => setDeviceDark(true));

    expect(getChoice()).toBe('system');
    expect(getMode()).toBe('dark');
  });

  it('asks the backend again after a failed save when it had not yet said what it held', async () => {
    let reads = 0;
    fakeApi({
      'GET /api/settings': () => (++reads === 1 ? new Promise(() => {}) : { theme: 'dark' }),
      'PUT /api/settings': () => failure(500, 'The server had a problem.'),
    });
    const { result, client } = renderHookWithClient(() => {
      useStoredTheme();
      return useSaveTheme();
    });
    await waitFor(() => expect(client.getQueryState(['settings'])?.fetchStatus).toBe('fetching'));

    await act(() => result.current.mutateAsync('light').catch(() => undefined));

    await waitFor(() => expect(getChoice()).toBe('dark'));
  });

  it('changes nothing when the choice could not even be started', async () => {
    setChoice('light');
    const calls = fakeApi({ 'PUT /api/settings': (body) => body });
    const { result, client } = renderHookWithClient(useSaveTheme);
    vi.spyOn(client, 'cancelQueries').mockRejectedValue(new Error('Could not start.'));

    await act(() => result.current.mutateAsync('dark').catch(() => undefined));

    expect(getChoice()).toBe('light');
    expect(getMode()).toBe('light');
    expect(calls).toEqual([]);
  });

  it('is not undone by an older read that answers late', async () => {
    let answerRead: (value: unknown) => void = () => {};
    fakeApi({
      'GET /api/settings': () => new Promise((resolve) => (answerRead = resolve)),
      'PUT /api/settings': (body) => body,
    });
    const { result, client } = renderHookWithClient(() => {
      useStoredTheme();
      return useSaveTheme();
    });
    const readStatus = () => client.getQueryState(['settings'])?.fetchStatus;
    await waitFor(() => expect(readStatus()).toBe('fetching'));

    await act(() => result.current.mutateAsync('dark'));
    await act(async () => answerRead({ theme: 'light' }));
    await waitFor(() => expect(readStatus()).toBe('idle'));

    expect(getChoice()).toBe('dark');
    expect(getMode()).toBe('dark');
  });
});
