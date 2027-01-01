import type { QueryClient } from '@tanstack/react-query'
import type { TipTapNode } from '@notomate/editor/convert'
import type { HomeStats } from '@/api/home'
import { LIST_KEYS } from '@/lib/note-lists'

/** Queries whose data can hold the note. */
const NOTE_KEYS = [...LIST_KEYS, 'note', 'file-notes']

/** The to-do items under `node` in document order; a to-do is named by its position here. */
export function listTaskItems<T extends { type: string, content?: T[] }>(node: T, out: T[] = []): T[] {
  if (node.type === 'taskItem') out.push(node)
  node.content?.forEach((child) => listTaskItems(child, out))
  return out
}

/** Stored note content with one to-do (un)checked. */
export function withTodoChecked(content: string, index: number, checked: boolean): string {
  const doc = JSON.parse(content) as TipTapNode
  const item = listTaskItems(doc)[index]
  if (!item) return content
  item.attrs = { ...item.attrs, checked }
  return JSON.stringify(doc)
}

/** `data` with the note's content replaced wherever the note is in it; the same object if it is not. */
function replaceContent(data: unknown, noteId: string, content: string): unknown {
  if (Array.isArray(data)) {
    const next = data.map((d) => replaceContent(d, noteId, content))
    return next.some((d, i) => d !== data[i]) ? next : data
  }
  if (!data || typeof data !== 'object') return data
  const obj = data as Record<string, unknown>
  if (typeof obj.content === 'string') return obj.id === noteId ? { ...obj, content } : data
  const entries = Object.entries(obj).map(([k, v]) => [k, replaceContent(v, noteId, content)] as const)
  return entries.some(([k, v]) => v !== obj[k]) ? Object.fromEntries(entries) : data
}

/**
 * Show a to-do's new state in every loaded list and in the home page's to-do counts. They are not
 * refetched: the server saves and indexes the note a few seconds later, and a list filtered or
 * sorted by it would move the card from under the user's finger.
 */
export function showTodoChecked(queryClient: QueryClient, note: { id: string, workspaceId?: string, creatorId?: string }, content: string, checked: boolean) {
  for (const key of NOTE_KEYS) {
    queryClient.setQueriesData({ queryKey: [key] }, (data: unknown) => replaceContent(data, note.id, content))
  }
  queryClient.setQueriesData<HomeStats>({
    queryKey: ['home-stats'],
    // ['home-stats', weeks, workspaceId, creatorId]; without one, it covers them all.
    predicate: ({ queryKey }) => (!queryKey[2] || queryKey[2] === note.workspaceId) && (!queryKey[3] || queryKey[3] === note.creatorId),
  }, (stats) => {
    if (!stats) return stats
    const done = checked ? 1 : -1
    return { ...stats, tasks: { open: Math.max(0, stats.tasks.open - done), done: Math.max(0, stats.tasks.done + done) } }
  })
}
