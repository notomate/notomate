import type { QueryClient } from '@tanstack/react-query'
import { isAxiosError } from 'axios'
import { deleteBlankNote } from '@/api/note'
import { useCurrentUserStore } from '@/stores/current-user'

const RETRY_MS = 1000

/** Lists that can show the note. */
const LIST_KEYS = ['notes', 'notes-search', 'notes-calendar', 'notes-map', 'home-calendar', 'home-map', 'home', 'home-stats', 'home-search']

/** The user's setting; off until the user is known. */
export const deletesBlankNotes = () => {
  const { user } = useCurrentUserStore.getState()
  return !!user && user.preferences?.deleteBlankNotes !== false
}

/**
 * Delete a note that was left blank. The server decides: it answers 409 when the note has
 * content, comments, sub-pages and so on, or when the text the user just erased is still
 * being saved, hence the one retry. Failing is fine, the note then simply stays.
 */
export async function discardBlankNote(queryClient: QueryClient, workspaceId: string, noteId: string) {
  if (!deletesBlankNotes()) return
  // The user may have come straight back to it.
  const isOpen = () => window.location.pathname.endsWith(`/notes/${noteId}`)
  try {
    if (isOpen()) return
    try {
      await deleteBlankNote(workspaceId, noteId)
    } catch (error) {
      if (!isAxiosError(error) || error.response?.status !== 409) return
      await new Promise((resolve) => setTimeout(resolve, RETRY_MS))
      if (isOpen()) return
      await deleteBlankNote(workspaceId, noteId)
    }
    await Promise.all(LIST_KEYS.map((key) => queryClient.invalidateQueries({ queryKey: [key] })))
  } catch {
    // Kept.
  }
}
