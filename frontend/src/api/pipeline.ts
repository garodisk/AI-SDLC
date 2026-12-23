import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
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
 * Moves a card. The board redraws at once with `applyMove`; the server's board
 * replaces it when it answers, and a failure puts the old board back.
 */
export function useMoveDeal() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ dealId, stage, index }: Move) =>
      api<Board>(`/api/deals/${dealId}/move`, { method: 'POST', body: { stage, index } }),
    onMutate: async ({ dealId, stage, index }: Move) => {
      await client.cancelQueries({ queryKey: KEYS.pipeline });
      const before = client.getQueryData<Board>(KEYS.pipeline);
      if (before) client.setQueryData(KEYS.pipeline, applyMove(before, dealId, stage, index, isoDate(new Date())));
      return { before };
    },
    onError: (_error, _move, context) => {
      if (context?.before) client.setQueryData(KEYS.pipeline, context.before);
    },
    onSuccess: (board) => client.setQueryData(KEYS.pipeline, board),
    onSettled: () => refresh(client, [KEYS.deals, KEYS.dashboard, KEYS.contacts, KEYS.organizations]),
  });
}
