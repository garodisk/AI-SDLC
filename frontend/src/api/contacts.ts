import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, KEYS, refresh, type Schemas } from './client';

export type Contact = Schemas['Contact'];
export type ContactDetail = Schemas['ContactDetail'];
export type ContactIn = Schemas['ContactIn'];
export type Status = Contact['status'];

export function useContacts() {
  return useQuery({
    queryKey: KEYS.contacts,
    queryFn: () => api<Contact[]>('/api/contacts'),
  });
}

export function useContact(id: number) {
  return useQuery({
    queryKey: [...KEYS.contacts, id],
    queryFn: () => api<ContactDetail>(`/api/contacts/${id}`),
  });
}

export function useSaveContact() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id?: number; data: ContactIn }) =>
      api<ContactDetail>(id ? `/api/contacts/${id}` : '/api/contacts', {
        method: id ? 'PUT' : 'POST',
        body: data,
      }),
    onSuccess: () =>
      refresh(client, [
        KEYS.contacts,
        KEYS.organizations,
        KEYS.deals,
        KEYS.pipeline,
        KEYS.dashboard,
      ]),
  });
}

export function useDeleteContact() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => api<void>(`/api/contacts/${id}`, { method: 'DELETE' }),
    onSuccess: (_result, id) => {
      client.removeQueries({ queryKey: [...KEYS.contacts, id] });
      return refresh(client, [
        KEYS.contacts,
        KEYS.organizations,
        KEYS.deals,
        KEYS.pipeline,
        KEYS.dashboard,
      ]);
    },
  });
}
