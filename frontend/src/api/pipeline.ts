import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef } from 'react';
import { applyMove } from '../lib/board';
import { isoDate } from '../lib/format';
import { api, KEYS, refresh, type Schemas } from './client';
import type { Stage } from './deals';

export type Board = Schemas['Board'];
export type Column = Schemas['Column'];

export function usePipeline() {
  return useQuery({
    queryKey: KEYS.pipeline,
    queryFn: () => api<Board>('/api/pipeline'),
  });
}

export interface Move {
  dealId: number;
  stage: Stage;
  index: number;
}

/**
 * Moves a card. The board redraws at once with `applyMove`, and the server's
 * board replaces it when it answers.
 *
 * Moves can overlap when cards are dropped quickly. Only the last one to answer
 * takes the server's board, since an earlier answer doesn't include the moves
 * after it. A failed move puts its snapshot back only if nothing else is moving,
 * since the snapshot would also undo the others. Either way, once every move has
 * answered, the board is fetched again so it matches the server.
 */
export function useMoveDeal() {
  const client = useQueryClient();
  const inFlight = useRef(0);
  return useMutation({
    mutationFn: ({ dealId, stage, index }: Move) =>
      api<Board>(`/api/deals/${dealId}/move`, { method: 'POST', body: { stage, index } }),
    onMutate: async ({ dealId, stage, index }: Move) => {
      inFlight.current += 1;
      await client.cancelQueries({ queryKey: KEYS.pipeline });
      const before = client.getQueryData<Board>(KEYS.pipeline);
      if (before)
        client.setQueryData(
          KEYS.pipeline,
          applyMove(before, dealId, stage, index, isoDate(new Date())),
        );
      return { before };
    },
    onError: (_error, _move, context) => {
      if (inFlight.current === 1 && context?.before)
        client.setQueryData(KEYS.pipeline, context.before);
    },
    onSuccess: (board) => {
      if (inFlight.current === 1) client.setQueryData(KEYS.pipeline, board);
    },
    onSettled: () => {
      inFlight.current -= 1;
      const others = [KEYS.deals, KEYS.dashboard, KEYS.contacts, KEYS.organizations];
      return refresh(client, inFlight.current === 0 ? [KEYS.pipeline, ...others] : others);
    },
  });
}
