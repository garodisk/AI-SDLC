import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { board, deal } from '../test/fixtures';
import {
  listsRefreshedAfterWrite,
  renderBesideLists,
  renderHookWithClient,
} from '../test/queryHooks';
import { failure, fakeApi } from '../test/render';
import { KEYS } from './client';
import { useMoveDeal, usePipeline, type Board } from './pipeline';

function setup(start: Board) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity }, mutations: { retry: false } },
  });
  client.setQueryData(KEYS.pipeline, start);
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  // The board is on screen (an active query), as on the pipeline page.
  const { result: both } = renderHook(() => ({ move: useMoveDeal(), board: usePipeline() }), {
    wrapper,
  });
  const result = {
    get current() {
      return both.current.move;
    },
  };
  const stageOf = (id: number) =>
    client
      .getQueryData<Board>(KEYS.pipeline)!
      .columns.find((column) => column.deals.some((d) => d.id === id))!.stage;
  return { result, stageOf };
}

describe('useMoveDeal', () => {
  it("a move that fails while another is saving doesn't undo the other, and the board is fetched again", async () => {
    const x = deal({ id: 101, stage: 'new' });
    const y = deal({ id: 102, stage: 'new' });
    const start = board([x, y]);
    const saved = board([x, { ...y, stage: 'won' }]);
    let answerX!: (answer: Response) => void;
    let answerY!: (answer: Board) => void;
    const calls = fakeApi({
      'POST /api/deals/101/move': () => new Promise<Response>((resolve) => (answerX = resolve)),
      'POST /api/deals/102/move': () => new Promise<Board>((resolve) => (answerY = resolve)),
      'GET /api/pipeline': () => saved,
    });
    const { result, stageOf } = setup(start);

    let moveX!: Promise<unknown>;
    let moveY!: Promise<unknown>;
    await act(async () => {
      moveX = result.current
        .mutateAsync({ dealId: 101, stage: 'qualified', index: 0 })
        .catch((e: Error) => e);
      moveY = result.current.mutateAsync({ dealId: 102, stage: 'won', index: 0 });
    });
    await waitFor(() => expect(stageOf(102)).toBe('won'));

    await act(async () => answerX(failure(422, 'Nope.')));
    expect(((await moveX) as Error).message).toBe('Nope.');
    expect(stageOf(102)).toBe('won'); // X's snapshot would have put Y back in New

    await act(async () => answerY(saved));
    await moveY;
    await waitFor(() =>
      expect(calls.some((c) => c.method === 'GET' && c.path === '/api/pipeline')).toBe(true),
    );
    await waitFor(() => expect(stageOf(101)).toBe('new'));
  });

  it('a failed move on its own goes straight back', async () => {
    const x = deal({ id: 201, stage: 'new' });
    const start = board([x]);
    fakeApi({
      'POST /api/deals/201/move': () => failure(404, "That deal doesn't exist."),
      'GET /api/pipeline': () => start,
    });
    const { result, stageOf } = setup(start);

    await act(async () => {
      await result.current
        .mutateAsync({ dealId: 201, stage: 'proposal', index: 0 })
        .catch(() => undefined);
    });
    expect(stageOf(201)).toBe('new');
  });
});

function stageInCache(client: QueryClient, dealId: number) {
  return client
    .getQueryData<Board>(KEYS.pipeline)
    ?.columns.find((column) => column.deals.some((d) => d.id === dealId))?.stage;
}

describe('usePipeline', () => {
  it('loads the board', async () => {
    const start = board([deal({ id: 401, stage: 'new' })]);
    const calls = fakeApi({ 'GET /api/pipeline': () => start });
    const { result } = renderHookWithClient(usePipeline);

    await waitFor(() => expect(result.current.data).toEqual(start));

    expect(calls).toEqual([{ method: 'GET', path: '/api/pipeline', body: undefined }]);
  });

  it("reports the server's message when loading fails", async () => {
    fakeApi({ 'GET /api/pipeline': () => failure(500, 'The server had a problem.') });
    const { result } = renderHookWithClient(usePipeline);

    await waitFor(() => expect(result.current.error?.message).toBe('The server had a problem.'));
  });
});

describe('useMoveDeal while the board is on screen', () => {
  it('shows the card in its new column at once, sends the move, and then takes the board the server answers with', async () => {
    const card = deal({ id: 301, stage: 'new' });
    const start = board([card]);
    const saved = board([{ ...card, stage: 'qualified', name: 'As the server has it' }]);
    let server = start;
    let answer!: (answered: Board) => void;
    const { result, client, calls } = await renderBesideLists(useMoveDeal, {
      'GET /api/pipeline': () => server,
      'POST /api/deals/301/move': () => new Promise<Board>((resolve) => (answer = resolve)),
    });

    let move!: Promise<unknown>;
    await act(async () => {
      move = result.current.mutateAsync({ dealId: 301, stage: 'qualified', index: 0 });
    });
    expect(stageInCache(client, 301)).toBe('qualified');
    expect(calls).toContainEqual({
      method: 'POST',
      path: '/api/deals/301/move',
      body: { stage: 'qualified', index: 0 },
    });

    server = saved;
    await act(async () => answer(saved));
    await move;
    expect(client.getQueryData<Board>(KEYS.pipeline)).toEqual(saved);
  });

  it('refreshes everything that shows deals once the move has answered', async () => {
    const card = deal({ id: 302, stage: 'new' });
    const { result, calls } = await renderBesideLists(useMoveDeal, {
      'GET /api/pipeline': () => board([card]),
      'POST /api/deals/302/move': () => board([{ ...card, stage: 'proposal' }]),
    });

    await act(() => result.current.mutateAsync({ dealId: 302, stage: 'proposal', index: 0 }));

    expect(listsRefreshedAfterWrite(calls)).toEqual([
      'contacts',
      'dashboard',
      'deals',
      'organizations',
      'pipeline',
    ]);
  });

  it("keeps a quick second move when the first one's answer comes back, until the last answer", async () => {
    const x = deal({ id: 311, stage: 'new' });
    const y = deal({ id: 312, stage: 'new' });
    const start = board([x, y]);
    const afterFirstOnly = board([x, { ...y, stage: 'won' }]);
    const afterBoth = board([
      { ...x, stage: 'qualified' },
      { ...y, stage: 'won' },
    ]);
    let server = start;
    let answerX!: (answered: Board) => void;
    const { result, client } = await renderBesideLists(useMoveDeal, {
      'GET /api/pipeline': () => server,
      'POST /api/deals/311/move': () => new Promise<Board>((resolve) => (answerX = resolve)),
      'POST /api/deals/312/move': () => afterFirstOnly,
    });

    let moveX!: Promise<unknown>;
    let moveY!: Promise<unknown>;
    await act(async () => {
      moveX = result.current.mutateAsync({ dealId: 311, stage: 'qualified', index: 0 });
      moveY = result.current.mutateAsync({ dealId: 312, stage: 'won', index: 0 });
    });
    await moveY;
    expect(stageInCache(client, 311)).toBe('qualified'); // Y's board doesn't have X's move in it
    expect(stageInCache(client, 312)).toBe('won');

    server = afterBoth;
    await act(async () => answerX(afterBoth));
    await moveX;
    await waitFor(() => expect(client.getQueryData(KEYS.pipeline)).toEqual(afterBoth));
  });
});

describe('useMoveDeal before the board has loaded', () => {
  it('sends the move and keeps the board the server answers with', async () => {
    const card = deal({ id: 321, stage: 'new' });
    const saved = board([{ ...card, stage: 'negotiation' }]);
    const calls = fakeApi({ 'POST /api/deals/321/move': () => saved });
    const { result, client } = renderHookWithClient(useMoveDeal);

    await act(() => result.current.mutateAsync({ dealId: 321, stage: 'negotiation', index: 2 }));

    expect(calls).toEqual([
      { method: 'POST', path: '/api/deals/321/move', body: { stage: 'negotiation', index: 2 } },
    ]);
    expect(client.getQueryData(KEYS.pipeline)).toEqual(saved);
  });

  it("fails with the server's message, with no board to put back", async () => {
    fakeApi({ 'POST /api/deals/322/move': () => failure(404, "That deal doesn't exist.") });
    const { result, client } = renderHookWithClient(useMoveDeal);

    await expect(
      act(() => result.current.mutateAsync({ dealId: 322, stage: 'won', index: 0 })),
    ).rejects.toThrow("That deal doesn't exist.");

    expect(client.getQueryData(KEYS.pipeline)).toBeUndefined();
  });
});
