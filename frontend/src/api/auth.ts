import { useQuery } from '@tanstack/react-query';
import { api, KEYS, type Schemas } from './client';

export type Me = Schemas['Me'];

/** The signed-in person's name, initials and email. */
export function useMe() {
  return useQuery({
    queryKey: KEYS.me,
    queryFn: () => api<Me>('/api/me'),
  });
}
