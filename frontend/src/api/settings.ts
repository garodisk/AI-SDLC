import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { getChoice, setChoice, type ThemeChoice } from '../lib/theme';
import { api, KEYS, type Schemas } from './client';

export type Settings = Schemas['Settings'];

/** The signed-in person's own settings. */
export function useSettings() {
  return useQuery({
    queryKey: KEYS.settings,
    queryFn: () => api<Settings>('/api/settings'),
  });
}

/**
 * Keeps the page in the choice the backend holds for this person. The browser's copy only gets
 * the first paint right, so whatever the backend says wins once it answers. If it can't be
 * reached, the page stays as it is.
 */
export function useStoredTheme() {
  const stored = useSettings().data?.theme;
  useEffect(() => {
    if (stored) setChoice(stored);
  }, [stored]);
}

/**
 * Saves the choice. The page switches at once, and goes back to the choice it had if the save
 * fails, so the page never shows a choice the backend doesn't hold.
 */
export function useSaveTheme() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (theme: ThemeChoice) =>
      api<Settings>('/api/settings', { method: 'PUT', body: { theme } }),
    onMutate: async (theme) => {
      // An answer to an earlier read must not undo this choice.
      await client.cancelQueries({ queryKey: KEYS.settings });
      const before = getChoice();
      const stored = client.getQueryData<Settings>(KEYS.settings);
      setChoice(theme);
      client.setQueryData<Settings>(KEYS.settings, { theme });
      return { before, stored };
    },
    onError: (_error, _theme, context) => {
      if (!context) return;
      setChoice(context.before);
      if (context.stored) client.setQueryData<Settings>(KEYS.settings, context.stored);
      else void client.invalidateQueries({ queryKey: KEYS.settings }); // nothing was known: ask
    },
  });
}
