import { HocuspocusProvider } from '@hocuspocus/provider'
import * as Y from 'yjs'
import type { Block, Doc } from '@notomate/editor'
import { parseTiptap, tiptapToDoc } from '@notomate/editor/convert'

/** How long to wait for the collab server before giving up on a change. */
const TIMEOUT_MS = 10_000
/** A room stays open this long after a change, so ticking several to-dos opens it once. */
const LINGER_MS = 1500

/** The to-do blocks of an editor document, in the order of `listTaskItems`. */
function todoBlocks({ blocks, rootIds }: Pick<Doc, 'blocks' | 'rootIds'>): Block[] {
  const out: Block[] = []
  const walk = (ids: string[] = []) => ids.forEach((id) => {
    const block = blocks[id]
    if (!block) return
    if (block.type === 'todo') out.push(block)
    walk(block.children)
  })
  walk(rootIds)
  return out
}

interface Room {
  yDoc: Y.Doc
  provider: HocuspocusProvider
  synced: Promise<void>
  /** Rejects when the room closes. */
  closed: Promise<never>
  close: (reason: string) => void
  pending: number
  linger?: ReturnType<typeof setTimeout>
}

const rooms = new Map<string, Room>()

function openRoom(noteId: string): Room {
  const yDoc = new Y.Doc()
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
  let onSynced = () => {}
  let onClosed: (error: Error) => void = () => {}
  const synced = new Promise<void>((resolve) => { onSynced = resolve })
  const closed = new Promise<never>((_, reject) => { onClosed = reject })
  // Closing an idle room is no error.
  closed.catch(() => {})

  const room: Room = {
    yDoc,
    synced,
    closed,
    pending: 0,
    close: (reason) => {
      if (rooms.get(noteId) !== room) return
      rooms.delete(noteId)
      clearTimeout(room.linger)
      onClosed(new Error(reason))
      room.provider.destroy()
      yDoc.destroy()
    },
    provider: new HocuspocusProvider({
      url: `${protocol}//${window.location.host}/ws/notes/${noteId}`,
      name: `note:${noteId}`,
      document: yDoc,
      // Not a reader: nobody should see a collaborator appear in the note.
      awareness: null,
      onSynced: () => onSynced(),
      onAuthenticationFailed: ({ reason }) => room.close(reason),
    }),
  }
  rooms.set(noteId, room)
  return room
}

/** Resolves once the server has every change made in the room. */
const sent = (provider: HocuspocusProvider) => new Promise<void>((resolve) => {
  if (!provider.hasUnsyncedChanges) return resolve()
  const check = () => {
    if (provider.hasUnsyncedChanges) return
    provider.off('unsyncedChanges', check)
    resolve()
  }
  provider.on('unsyncedChanges', check)
})

/**
 * (Un)check a to-do of a note that is not open in the editor. It goes through the note's
 * collab room, like an edit made there: writing the note over REST would be lost to an open
 * room, and would undo what others changed since `content` was loaded.
 *
 * @param content the note as the user sees it, in which the to-do is number `index`
 */
export async function saveTodoChecked(noteId: string, content: string, index: number, checked: boolean) {
  const room = rooms.get(noteId) ?? openRoom(noteId)
  clearTimeout(room.linger)
  room.pending++
  const timeout = setTimeout(() => room.close('timed out'), TIMEOUT_MS)
  try {
    await Promise.race([room.synced, room.closed])
    if (room.provider.authorizedScope === 'readonly') throw new Error('the note is read-only')

    const blocks = room.yDoc.getMap<Block>('blocks')
    const rootIds = room.yDoc.getMap('meta').get('rootIds') as string[]
    const seen = todoBlocks(tiptapToDoc(parseTiptap(content).doc))[index]
    // Notes last saved before blocks had ids get new ones in the room, so match those by position and text.
    const sameId = seen && blocks.get(seen.id)
    const samePlace = todoBlocks({ blocks: blocks.toJSON(), rootIds })[index]
    const target = sameId?.type === 'todo' ? sameId : samePlace?.html === seen?.html ? samePlace : undefined
    if (!target) throw new Error('the to-do is no longer in the note')

    if (!!target.props.checked !== checked) {
      blocks.set(target.id, { ...target, props: { ...target.props, checked } })
      await Promise.race([sent(room.provider), room.closed])
    }
  } finally {
    clearTimeout(timeout)
    if (--room.pending === 0) room.linger = setTimeout(() => room.close('idle'), LINGER_MS)
  }
}
