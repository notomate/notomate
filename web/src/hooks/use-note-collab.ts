import { useEffect, useRef, useState, useCallback } from 'react'
import { HocuspocusProvider } from '@hocuspocus/provider'
import * as Y from 'yjs'
import { retryWhenUnavailable } from '@/lib/collab-retry'
import { isBlankRoom } from '@/lib/blank-note'

interface UseNoteCollabOptions {
  noteId: string
  workspaceId: string
  enabled: boolean
  /** Called when the user leaves a note that is blank, with nothing unsent and nobody else in it. */
  onLeaveBlank?: (workspaceId: string, noteId: string) => void
}

export interface NoteRoom {
  yDoc: Y.Doc
  provider: HocuspocusProvider
}

/**
 * Hocuspocus room of a note. Layout (see collab/src/notes/note-doc.js):
 * `blocks` holds one entry per editor block, `meta` the title and root block order.
 */
export function useNoteCollab(options: UseNoteCollabOptions) {
  const { noteId, workspaceId, enabled } = options

  const onLeaveBlankRef = useRef(options.onLeaveBlank)
  onLeaveBlankRef.current = options.onLeaveBlank

  const roomRef = useRef<NoteRoom | null>(null)
  const [room, setRoom] = useState<NoteRoom | null>(null)
  const [isConnected, setIsConnected] = useState(false)
  const [isSynced, setIsSynced] = useState(false)
  const [title, setTitle] = useState('')

  useEffect(() => {
    if (!enabled || !noteId || !workspaceId) return

    let connected = false
    const yDoc = new Y.Doc()
    const yMeta = yDoc.getMap('meta')

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
    const url = `${protocol}//${window.location.host}/ws/notes/${noteId}`

    const provider = new HocuspocusProvider({
      url,
      name: `note:${noteId}`,
      document: yDoc,
      onConnect() {
        connected = true
        setIsConnected(true)
      },
      onDisconnect() {
        connected = false
        setIsConnected(false)
      },
      onSynced() {
        setIsSynced(true)
      },
    })

    retryWhenUnavailable(provider)

    const next = { yDoc, provider }
    roomRef.current = next
    setRoom(next)

    const metaObserver = () => {
      const newTitle = yMeta.get('title')
      if (newTitle !== undefined) setTitle(newTitle as string)
    }
    yMeta.observe(metaObserver)
    metaObserver()

    return () => {
      // Offline or unsent edits, here or on another device, may exist that the server can't see.
      const leftBlank = connected && provider.isSynced && !provider.hasUnsyncedChanges
        && (provider.awareness?.getStates().size ?? 0) <= 1 && isBlankRoom(yDoc)
      yMeta.unobserve(metaObserver)
      provider.destroy()
      yDoc.destroy()
      roomRef.current = null
      setRoom(null)
      setIsConnected(false)
      setIsSynced(false)
      setTitle('')
      if (leftBlank) onLeaveBlankRef.current?.(workspaceId, noteId)
    }
  }, [noteId, workspaceId, enabled])

  const sendUpdateTitle = useCallback((newTitle: string) => {
    const r = roomRef.current
    if (r) r.yDoc.getMap('meta').set('title', newTitle)
    setTitle(newTitle)
  }, [])

  return {
    isConnected,
    isSynced,
    // Synced once is enough: after a reconnect the room catches up through normal updates.
    isReady: isSynced,
    title,
    sendUpdateTitle,
    room,
  }
}
