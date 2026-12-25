import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, KEYS, refresh, type Schemas } from './client';

export type Organization = Schemas['OrganizationRow'];
export type OrganizationDetail = Schemas['OrganizationDetail'];
export type OrganizationIn = Schemas['OrganizationIn'];
export type Industry = NonNullable<OrganizationIn['industry']>;
export type DeleteImpact = Schemas['DeleteImpact'];

export const INDUSTRIES: Industry[] = [
  'Software',
  'Financial services',
  'Healthcare',
  'Retail',
  'Manufacturing',
  'Logistics',
  'Education',
  'Media',
  'Professional services',
  'Other',
];

export function useOrganizations() {
  return useQuery({
    queryKey: KEYS.organizations,
    queryFn: () => api<Organization[]>('/api/organizations'),
  });
}

export function useOrganization(id: number) {
  return useQuery({
    queryKey: [...KEYS.organizations, id],
    queryFn: () => api<OrganizationDetail>(`/api/organizations/${id}`),
  });
}

/** Names show up on contacts, deals, the board and the dashboard, so all of them refresh. */
export function useSaveOrganization() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id?: number; data: OrganizationIn }) =>
      api<OrganizationDetail>(id ? `/api/organizations/${id}` : '/api/organizations', {
        method: id ? 'PUT' : 'POST',
        body: data,
      }),
    onSuccess: () =>
      refresh(client, [
        KEYS.organizations,
        KEYS.contacts,
        KEYS.deals,
        KEYS.pipeline,
        KEYS.dashboard,
      ]),
  });
}

export function useDeleteOrganization() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => api<void>(`/api/organizations/${id}`, { method: 'DELETE' }),
    onSuccess: (_result, id) => {
      client.removeQueries({ queryKey: [...KEYS.organizations, id] });
      return refresh(client, [
        KEYS.organizations,
        KEYS.contacts,
        KEYS.deals,
        KEYS.pipeline,
        KEYS.dashboard,
      ]);
    },
  });
}
