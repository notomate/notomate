import { parseTiptap, tiptapToDoc } from '@notomate/editor/convert'
import type { NoteRoom } from '@/hooks/use-note-collab'

/**
 * Replace a note room's content and title with a stored version, in one
 * transaction so every open editor (this one included, via yjsSync) gets a
 * consistent document and collab saves it to the note the usual way.
 * Mirrors writeTiptap in collab/src/notes/note-doc.js.
 */
export function writeVersionToRoom(room: NoteRoom, title: string, content: string) {
  const { doc } = parseTiptap(content)
  const converted = tiptapToDoc(doc)
  const { yDoc } = room
  yDoc.transact(() => {
    const blocks = yDoc.getMap('blocks')
    const meta = yDoc.getMap('meta')
    for (const id of [...blocks.keys()]) blocks.delete(id)
    for (const [id, block] of Object.entries(converted.blocks)) blocks.set(id, block)
    meta.set('rootIds', converted.rootIds)
    meta.set('title', title)
  })
}
