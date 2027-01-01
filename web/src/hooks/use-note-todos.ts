import { useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import type { NoteData } from '@/api/note'
import { showTodoChecked, withTodoChecked } from '@/lib/note-todos'
import { useCurrentUserStore } from '@/stores/current-user'
import { useToastStore } from '@/stores/toast'
import { useWorkspaceStore } from '@/stores/workspace'

/** Whether the user may edit the note, by the rules of the API and the collab server. */
function useCanEditNote(note: NoteData) {
  const userId = useCurrentUserStore((s) => s.user?.id)
  const isMember = useWorkspaceStore((s) => s.workspaces.some((w) => w.id === note.workspace_id))
  return !!userId && isMember && (note.visibility !== 'private' || note.created_by_id === userId)
}

/** The content of a note shown outside the editor, and a way to tick its to-dos there. */
export function useNoteTodos(note: NoteData, enabled: boolean) {
  const { t } = useTranslation()
  const { addToast } = useToastStore()
  const queryClient = useQueryClient()
  const canEdit = useCanEditNote(note)

  // Shown at once, and for notes that are not read from a query. Dropped when the note itself changes.
  const [edited, setEdited] = useState({ from: note.content, content: note.content })
  if (edited.from !== note.content) setEdited({ from: note.content, content: note.content })
  const content = edited.from === note.content ? edited.content : note.content
  const contentRef = useRef(content)
  contentRef.current = content
  const saving = useRef(new Set<number>())

  const show = (id: string, index: number, checked: boolean) => {
    const next = withTodoChecked(contentRef.current, index, checked)
    contentRef.current = next
    setEdited((prev) => ({ ...prev, content: next }))
    showTodoChecked(queryClient, { id, workspaceId: note.workspace_id, creatorId: note.created_by_id }, next, checked)
  }

  const toggle = async (index: number, checked: boolean) => {
    if (!note.id || saving.current.has(index)) return
    saving.current.add(index)
    const seen = contentRef.current
    show(note.id, index, checked)
    try {
      // Loaded when first needed: the pages that list notes don't use the collab client otherwise.
      const { saveTodoChecked } = await import('@/lib/save-todo')
      await saveTodoChecked(note.id, seen, index, checked)
    } catch {
      show(note.id, index, !checked)
      addToast({ title: t('messages.saveNoteFailed'), type: 'error' })
    } finally {
      saving.current.delete(index)
    }
  }

  return { content, onToggleTodo: enabled && canEdit && note.id ? toggle : undefined }
}
