import { act, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { getTheme, setTheme, THEME_CACHE_KEY } from '../lib/theme';
import { renderHookWithClient } from '../test/queryHooks';
import { failure, fakeApi } from '../test/render';
import { useSaveTheme, useSettings, useStoredTheme } from './settings';

describe('useSettings', () => {
  it('loads the stored mode', async () => {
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
  it('puts the page in the stored mode, over the browser copy', async () => {
    setTheme('light');
    fakeApi({ 'GET /api/settings': () => ({ theme: 'dark' }) });

    renderHookWithClient(useStoredTheme);

    await waitFor(() => expect(getTheme()).toBe('dark'));
    expect(localStorage.getItem(THEME_CACHE_KEY)).toBe('dark');
  });

  it('leaves the page as it is when the backend cannot answer', async () => {
    setTheme('dark');
    fakeApi({ 'GET /api/settings': () => failure(500, 'The server had a problem.') });

    const { client } = renderHookWithClient(useStoredTheme);
    await waitFor(() => expect(client.getQueryState(['settings'])?.status).toBe('error'));

    expect(getTheme()).toBe('dark');
  });
});

describe('useSaveTheme', () => {
  it('sends the mode to the backend', async () => {
    const calls = fakeApi({ 'PUT /api/settings': (body) => body });
    const { result } = renderHookWithClient(useSaveTheme);

    await act(() => result.current.mutateAsync('dark'));

    expect(calls).toEqual([{ method: 'PUT', path: '/api/settings', body: { theme: 'dark' } }]);
  });

  it('switches the page at once, before the backend has answered', async () => {
    let answer: (value: unknown) => void = () => {};
    fakeApi({ 'PUT /api/settings': () => new Promise((resolve) => (answer = resolve)) });
    const { result } = renderHookWithClient(useSaveTheme);

    act(() => result.current.mutate('dark'));

    await waitFor(() => expect(getTheme()).toBe('dark'));
    expect(result.current.isPending).toBe(true);
    await act(async () => answer({ theme: 'dark' }));
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(getTheme()).toBe('dark');
  });

  it('puts the old mode back when the save fails', async () => {
    setTheme('light');
    fakeApi({ 'PUT /api/settings': () => failure(500, 'The server had a problem.') });
    const { result } = renderHookWithClient(useSaveTheme);

    await act(() => result.current.mutateAsync('dark').catch(() => undefined));

    expect(getTheme()).toBe('light');
    expect(localStorage.getItem(THEME_CACHE_KEY)).toBe('light');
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

    expect(getTheme()).toBe('dark');
  });
});
