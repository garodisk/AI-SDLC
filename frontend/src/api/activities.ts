import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api, KEYS, refresh, type Schemas } from './client';

export type Activity = Schemas['Activity'];
export type ActivityIn = Schemas['ActivityIn'];
export type ActivityUpdate = Schemas['ActivityUpdate'];
export type ActivityType = Activity['type'];
export type LoggedType = ActivityIn['type'];

/** Activities show on contact and deal pages and on the dashboard. */
const AFTER_ACTIVITY_WRITE = [KEYS.contacts, KEYS.deals, KEYS.dashboard];

export function useLogActivity() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (data: ActivityIn) =>
      api<Activity>('/api/activities', { method: 'POST', body: data }),
    onSuccess: () => refresh(client, AFTER_ACTIVITY_WRITE),
  });
}

export function useEditActivity() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: number; data: ActivityUpdate }) =>
      api<Activity>(`/api/activities/${id}`, { method: 'PUT', body: data }),
    onSuccess: () => refresh(client, AFTER_ACTIVITY_WRITE),
  });
}

export function useSetDone() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, done }: { id: number; done: boolean }) =>
      api<Activity>(`/api/activities/${id}/done`, { method: 'POST', body: { done } }),
    onSuccess: () => refresh(client, AFTER_ACTIVITY_WRITE),
  });
}

export function useDeleteActivity() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => api<void>(`/api/activities/${id}`, { method: 'DELETE' }),
    onSuccess: () => refresh(client, AFTER_ACTIVITY_WRITE),
  });
}
