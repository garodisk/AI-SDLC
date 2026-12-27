import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { api, type Schemas } from './client';

export type SearchResults = Schemas['SearchResults'];
export type OrganizationResult = Schemas['OrganizationResult'];
export type ContactResult = Schemas['ContactResult'];
export type DealResult = Schemas['DealResult'];

/** How long typing must stop before the search goes to the server. */
export const SEARCH_PAUSE_MS = 200;

const SEARCH_KEY = ['search'] as const;

/** The text once typing has paused. An emptied box doesn't wait, so no old search lingers. */
function useDebouncedText(text: string, delayMs: number): string {
  const [debounced, setDebounced] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(text), text.trim() === '' ? 0 : delayMs);
    return () => clearTimeout(timer);
  }, [text, delayMs]);
  return debounced;
}

/**
 * The records matching what was typed, once typing has paused. `term` is what `results` answer,
 * which can trail `typed` by a keystroke or two. While a newer answer loads, `isStale` says the
 * results are the last ones, so the list doesn't blink away between keystrokes.
 */
export function useSearch(typed: string) {
  const paused = useDebouncedText(typed, SEARCH_PAUSE_MS);
  const term = typed.trim() === '' ? '' : paused;
  const searching = term !== '';
  const query = useQuery({
    queryKey: [...SEARCH_KEY, term],
    queryFn: () => api<SearchResults>(`/api/search?q=${encodeURIComponent(term)}`),
    enabled: searching,
    staleTime: 0, // records change often, so a repeated search asks again
    placeholderData: searching ? keepPreviousData : undefined,
  });
  return { term, results: query.data, isStale: query.isPlaceholderData, error: query.error };
}
