import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { board, deal } from '../test/fixtures';
import { failure, fakeApi } from '../test/render';
import { KEYS } from './client';
import { useMoveDeal, usePipeline, type Board } from './pipeline';

function setup(start: Board) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity }, mutations: { retry: false } } });
  client.setQueryData(KEYS.pipeline, start);
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  // The board is on screen (an active query), as on the pipeline page.
  const { result: both } = renderHook(() => ({ move: useMoveDeal(), board: usePipeline() }), { wrapper });
  const result = { get current() { return both.current.move; } };
  const stageOf = (id: number) =>
    client.getQueryData<Board>(KEYS.pipeline)!.columns.find((column) => column.deals.some((d) => d.id === id))!.stage;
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
      moveX = result.current.mutateAsync({ dealId: 101, stage: 'qualified', index: 0 }).catch((e: Error) => e);
      moveY = result.current.mutateAsync({ dealId: 102, stage: 'won', index: 0 });
    });
    await waitFor(() => expect(stageOf(102)).toBe('won'));

    await act(async () => answerX(failure(422, 'Nope.')));
    expect(((await moveX) as Error).message).toBe('Nope.');
    expect(stageOf(102)).toBe('won'); // X's snapshot would have put Y back in New

    await act(async () => answerY(saved));
    await moveY;
    await waitFor(() => expect(calls.some((c) => c.method === 'GET' && c.path === '/api/pipeline')).toBe(true));
    await waitFor(() => expect(stageOf(101)).toBe('new'));
  });

  it('a failed move on its own goes straight back', async () => {
    const x = deal({ id: 201, stage: 'new' });
    const start = board([x]);
    fakeApi({ 'POST /api/deals/201/move': () => failure(404, "That deal doesn't exist."), 'GET /api/pipeline': () => start });
    const { result, stageOf } = setup(start);

    await act(async () => {
      await result.current.mutateAsync({ dealId: 201, stage: 'proposal', index: 0 }).catch(() => undefined);
    });
    expect(stageOf(201)).toBe('new');
  });
});
