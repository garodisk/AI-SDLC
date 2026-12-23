import { useQuery } from '@tanstack/react-query';
import { api, KEYS, type Schemas } from './client';

export type Dashboard = Schemas['Dashboard'];

export function useDashboard() {
  return useQuery({
    queryKey: KEYS.dashboard,
    queryFn: () => api<Dashboard>('/api/dashboard'),
  });
}
