import { isDeepStrictEqual } from 'node:util'
import * as Y from 'yjs'
import { docToTiptap, parseTiptap, repairOrphans, tiptapToDoc } from '@notomate/editor/convert'

/**
 * Y.Doc layout of a note room, shared with the web editor
 * (web/src/hooks/use-note-collab.ts):
 *
 *   blocks: Y.Map<blockId, Block>   one entry per editor block, so concurrent edits
 *                                    to different blocks merge instead of overwriting
 *   meta:   Y.Map { title, rootIds }
 *
 * notes.content stays TipTap JSON; it is converted on load and on store.
 *
 * Older writers (the MCP collab client, web tabs opened before the switch) put the
 * whole TipTap JSON string in content.data. LEGACY_KEY writes are folded into blocks.
 */
export const LEGACY_MAP = 'content'
export const LEGACY_KEY = 'data'

const MIGRATE_ORIGIN = 'note-legacy-migration'

/**
 * Replace the room's blocks with a TipTap JSON string. Blocks that stay the same are
 * not rewritten, so a collaborator's concurrent edit to one of them survives.
 */
function writeTiptap(document, content) {
  const { doc, error } = parseTiptap(content)
  if (error) console.error('[note-doc] unreadable note content, starting from an empty document')
  const converted = tiptapToDoc(doc)
  const blocks = document.getMap('blocks')
  const meta = document.getMap('meta')
  for (const id of [...blocks.keys()]) if (!(id in converted.blocks)) blocks.delete(id)
  for (const [id, block] of Object.entries(converted.blocks)) {
    if (!isDeepStrictEqual(blocks.get(id), block)) blocks.set(id, block)
  }
  if (!isDeepStrictEqual(meta.get('rootIds'), converted.rootIds)) meta.set('rootIds', converted.rootIds)
}

/** Seed an empty room from the notes table. */
export function seedNoteDoc(document, note) {
  document.transact(() => {
    const meta = document.getMap('meta')
    if (!meta.has('rootIds')) writeTiptap(document, note.content)
    if (!meta.has('title')) meta.set('title', note.title || '')
  })
}

/** Write a note that was changed outside the room into it, as one edit. */
export function replaceNoteDoc(document, note) {
  document.transact(() => {
    writeTiptap(document, note.content)
    const meta = document.getMap('meta')
    if (meta.get('title') !== (note.title || '')) meta.set('title', note.title || '')
  })
}

const MAX_LOAD_ATTEMPTS = 5

/**
 * Fill an empty room from the database.
 *
 * Seeding or replacing creates Yjs items that exist nowhere else. They are saved before
 * any client sees them, so every later room of this note descends from the same document
 * and a tab that reconnects merges with it instead of adding a second copy of the note.
 * When another server saved its version first, that one is loaded instead.
 */
export async function loadNote(db, document, noteId) {
  for (let attempt = 0; attempt < MAX_LOAD_ATTEMPTS; attempt++) {
    const note = await db.findNoteWithState(noteId)
    if (!note) return

    const draft = new Y.Doc()
    if (note.state) {
      try {
        Y.applyUpdate(draft, note.state)
      } catch (err) {
        // The next edit stores a good state again.
        console.error(`[note-doc] unreadable state of note ${noteId}, using its content:`, err)
        seedNoteDoc(document, note)
        return
      }
    }
    if (!note.state) seedNoteDoc(draft, note)
    else if (note.stateStale) replaceNoteDoc(draft, note)

    const state = Y.encodeStateAsUpdate(draft)
    draft.destroy()
    const current = note.state && !note.stateStale
    if (current || (await db.saveNoteState(noteId, { title: note.title, content: note.content, state }))) {
      Y.applyUpdate(document, state)
      return
    }
  }
  throw Object.assign(new Error(`note ${noteId} kept changing while it was loaded`), { reason: 'unavailable' })
}

/** The room as TipTap JSON, or null when it was never seeded (nothing safe to store). */
export function readNoteContent(document) {
  const meta = document.getMap('meta')
  const rootIds = meta.get('rootIds')
  if (!Array.isArray(rootIds)) return null
  const doc = repairOrphans({ title: '', blocks: document.getMap('blocks').toJSON(), rootIds })
  return JSON.stringify(docToTiptap(doc))
}

/** Fold a legacy whole-document write into blocks. Returns true when one was found. */
export function migrateLegacyContent(document) {
  const legacy = document.getMap(LEGACY_MAP)
  const content = legacy.get(LEGACY_KEY)
  if (content === undefined) return false
  document.transact(() => {
    writeTiptap(document, typeof content === 'string' ? content : JSON.stringify(content))
    legacy.delete(LEGACY_KEY)
  }, MIGRATE_ORIGIN)
  return true
}
