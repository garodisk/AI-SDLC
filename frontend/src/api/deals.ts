import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, KEYS, refresh, type Schemas } from './client';

export type Deal = Schemas['Deal'];
export type DealDetail = Schemas['DealDetail'];
export type DealIn = Schemas['DealIn'];
export type Stage = Deal['stage'];
export type DealFilter = 'open' | 'won' | 'lost' | 'all';

/** All deals; the Deals page filters them in the browser so the counts stay in step. */
export function useDeals() {
  return useQuery({
    queryKey: [...KEYS.deals, 'all'],
    queryFn: () => api<Deal[]>('/api/deals?filter=all'),
  });
}

export function useDeal(id: number) {
  return useQuery({
    queryKey: [...KEYS.deals, id],
    queryFn: () => api<DealDetail>(`/api/deals/${id}`),
  });
}

/** A deal's stage, value and names show nearly everywhere, so everything refreshes. */
const AFTER_DEAL_WRITE = [
  KEYS.deals,
  KEYS.pipeline,
  KEYS.dashboard,
  KEYS.organizations,
  KEYS.contacts,
];

export function useSaveDeal() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id?: number; data: DealIn }) =>
      api<DealDetail>(id ? `/api/deals/${id}` : '/api/deals', {
        method: id ? 'PUT' : 'POST',
        body: data,
      }),
    onSuccess: () => refresh(client, AFTER_DEAL_WRITE),
  });
}

export function useDeleteDeal() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => api<void>(`/api/deals/${id}`, { method: 'DELETE' }),
    onSuccess: (_result, id) => {
      client.removeQueries({ queryKey: [...KEYS.deals, id] });
      return refresh(client, AFTER_DEAL_WRITE);
    },
  });
}
