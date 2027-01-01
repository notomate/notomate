import type { QueryClient } from '@tanstack/react-query'

/** Query keys of the lists that can show a note. */
export const LIST_KEYS = ['notes', 'trash', 'notes-search', 'notes-calendar', 'notes-map', 'home-calendar', 'home-map', 'home', 'home-stats', 'home-search', 'user-notes']

/** Refetch every note list after one of its notes changed or went away. */
export const invalidateNoteLists = (queryClient: QueryClient) =>
  Promise.all(LIST_KEYS.map((key) => queryClient.invalidateQueries({ queryKey: [key] })))
