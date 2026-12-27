import { act, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHookWithClient } from '../test/queryHooks';
import { failure, fakeApi } from '../test/render';
import { SEARCH_PAUSE_MS, useSearch, type SearchResults } from './search';

const NORTHWIND: SearchResults = {
  organizations: [{ id: 1, name: 'Northwind Labs', industry: 'Software' }],
  contacts: [],
  deals: [],
};

/** Renders `useSearch` for whatever `typed.text` holds, and again after it changes. */
function renderSearch(typed: { text: string }) {
  const rendered = renderHookWithClient(() => useSearch(typed.text));
  return {
    ...rendered,
    type(text: string) {
      typed.text = text;
      rendered.rerender();
    },
  };
}

const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

// The fake clock also follows real time, so the query library's own waiting still works.
beforeEach(() => vi.useFakeTimers({ shouldAdvanceTime: true }));
afterEach(() => vi.useRealTimers());

describe('useSearch', () => {
  it('asks the server once typing has paused, and returns what it finds', async () => {
    const calls = fakeApi({ 'GET /api/search?q=north': () => NORTHWIND });
    const search = renderSearch({ text: 'north' });

    expect(calls).toEqual([]);
    await wait(SEARCH_PAUSE_MS);

    await waitFor(() => expect(search.result.current.results).toEqual(NORTHWIND));
    expect(search.result.current.term).toBe('north');
    expect(calls).toEqual([{ method: 'GET', path: '/api/search?q=north', body: undefined }]);
  });

  it('sends one search for a run of quick keystrokes, not one for each', async () => {
    const calls = fakeApi({ 'GET /api/search?q=nor': () => NORTHWIND });
    const search = renderSearch({ text: 'n' });

    await wait(SEARCH_PAUSE_MS / 2);
    search.type('no');
    await wait(SEARCH_PAUSE_MS / 2);
    search.type('nor');
    await wait(SEARCH_PAUSE_MS);

    await waitFor(() => expect(search.result.current.results).toEqual(NORTHWIND));
    expect(calls.map((call) => call.path)).toEqual(['/api/search?q=nor']);
  });

  it('sends nothing for a blank box', async () => {
    const calls = fakeApi({});
    const search = renderSearch({ text: '   ' });

    await wait(SEARCH_PAUSE_MS);

    expect(calls).toEqual([]);
    expect(search.result.current.results).toBeUndefined();
  });

  it('sends the text as typed, made safe for an address', async () => {
    const calls = fakeApi({ 'GET /api/search?q=100%25%20%26%20co_': () => NORTHWIND });
    renderSearch({ text: '100% & co_' });

    await wait(SEARCH_PAUSE_MS);

    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0].path).toBe('/api/search?q=100%25%20%26%20co_');
  });

  it('keeps the last results, marked as old, while a newer search loads', async () => {
    let release = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    fakeApi({
      'GET /api/search?q=north': () => NORTHWIND,
      'GET /api/search?q=northw': async () => {
        await held;
        return { organizations: [], contacts: [], deals: [] };
      },
    });
    const search = renderSearch({ text: 'north' });
    await wait(SEARCH_PAUSE_MS);
    await waitFor(() => expect(search.result.current.results).toEqual(NORTHWIND));

    search.type('northw');
    await wait(SEARCH_PAUSE_MS);

    await waitFor(() => expect(search.result.current.term).toBe('northw'));
    expect(search.result.current.results).toEqual(NORTHWIND);
    expect(search.result.current.isStale).toBe(true);

    release();
    await waitFor(() => expect(search.result.current.isStale).toBe(false));
    expect(search.result.current.results?.organizations).toEqual([]);
  });

  it('drops the results as soon as the box is emptied', async () => {
    fakeApi({ 'GET /api/search?q=north': () => NORTHWIND });
    const search = renderSearch({ text: 'north' });
    await wait(SEARCH_PAUSE_MS);
    await waitFor(() => expect(search.result.current.results).toEqual(NORTHWIND));

    search.type('');

    expect(search.result.current.results).toBeUndefined();
    expect(search.result.current.term).toBe('');
  });

  it('asks again for a search it has answered before, since records change', async () => {
    const calls = fakeApi({
      'GET /api/search?q=north': () => NORTHWIND,
      'GET /api/search?q=south': () => NORTHWIND,
    });
    const search = renderSearch({ text: 'north' });
    await wait(SEARCH_PAUSE_MS);
    await waitFor(() => expect(calls).toHaveLength(1));
    search.type('south');
    await wait(SEARCH_PAUSE_MS);
    await waitFor(() => expect(calls).toHaveLength(2));

    search.type('north');
    await wait(SEARCH_PAUSE_MS);

    await waitFor(() => expect(calls).toHaveLength(3));
  });

  it("reports the server's message when the search fails", async () => {
    fakeApi({ 'GET /api/search?q=north': () => failure(500, 'The server had a problem.') });
    const search = renderSearch({ text: 'north' });

    await wait(SEARCH_PAUSE_MS);

    await waitFor(() =>
      expect(search.result.current.error?.message).toBe('The server had a problem.'),
    );
    expect(search.result.current.results).toBeUndefined();
  });
});
