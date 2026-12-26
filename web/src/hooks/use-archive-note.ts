import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { NoteData, updateNoteArchived } from '@/api/note'
import { invalidateNoteLists } from '@/lib/note-lists'
import { useToastStore } from '@/stores/toast'

/** Archives the note, or restores it with `mutate(false)`. */
export default function useArchiveNote(workspaceId: string | undefined, note: NoteData, onDone?: () => void) {
  const { t } = useTranslation()
  const { addToast } = useToastStore()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (archived: boolean) => {
      if (!workspaceId || !note.id) throw new Error('Missing required parameters')
      return updateNoteArchived(workspaceId, note.id, archived)
    },
    onSuccess: async (_, archived) => {
      onDone?.()
      addToast({ title: t(archived ? 'messages.noteArchived' : 'messages.noteUnarchived'), type: 'success' })
      await Promise.all([
        invalidateNoteLists(queryClient),
        queryClient.invalidateQueries({ queryKey: ['search-tags', workspaceId] }),
        queryClient.invalidateQueries({ queryKey: ['note', workspaceId, note.id] }),
      ])
    },
    onError: () => {
      addToast({ title: t('messages.updateArchivedFailed'), type: 'error' })
    },
  })
}
