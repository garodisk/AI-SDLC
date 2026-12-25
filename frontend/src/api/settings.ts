import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { getTheme, setTheme, type Theme } from '../lib/theme';
import { api, KEYS, type Schemas } from './client';

export type Settings = Schemas['Settings'];

export function useSettings() {
  return useQuery({
    queryKey: KEYS.settings,
    queryFn: () => api<Settings>('/api/settings'),
  });
}

/**
 * Keeps the page in the mode the backend holds. The browser's copy only gets the first paint
 * right, so whatever the backend says wins once it answers. If it can't be reached, the page
 * stays as it is.
 */
export function useStoredTheme() {
  const stored = useSettings().data?.theme;
  useEffect(() => {
    if (stored) setTheme(stored);
  }, [stored]);
}

/**
 * Saves the mode. The page switches at once, and goes back to the mode it had if the save
 * fails, so the page never shows a mode the backend doesn't hold.
 */
export function useSaveTheme() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (theme: Theme) =>
      api<Settings>('/api/settings', { method: 'PUT', body: { theme } }),
    onMutate: async (theme) => {
      // An answer to an earlier read must not undo this choice.
      await client.cancelQueries({ queryKey: KEYS.settings });
      const before = getTheme();
      setTheme(theme);
      client.setQueryData<Settings>(KEYS.settings, { theme });
      return { before };
    },
    onError: (_error, _theme, context) => {
      if (!context) return;
      setTheme(context.before);
      client.setQueryData<Settings>(KEYS.settings, { theme: context.before });
    },
  });
}
