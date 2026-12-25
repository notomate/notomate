import type * as Y from 'yjs'

/** Blocks that hold nothing but text; any other type (image, table, divider, ...) is content. */
const TEXT_BLOCKS = new Set(['paragraph', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'bullet', 'numbered', 'todo', 'quote'])

/** Whether a synced note room has no title and no content. Unknown or unreadable blocks count as content. */
export function isBlankRoom(yDoc: Y.Doc): boolean {
  const meta = yDoc.getMap('meta')
  // Never seeded, so nothing is known about the note.
  if (!Array.isArray(meta.get('rootIds'))) return false
  if (String(meta.get('title') ?? '').trim()) return false
  for (const raw of yDoc.getMap('blocks').values()) {
    const block = raw as { type?: unknown; html?: unknown } | null
    if (typeof block?.type !== 'string' || !TEXT_BLOCKS.has(block.type)) return false
    const html = typeof block.html === 'string' ? block.html : ''
    if (html.replace(/<br\s*\/?>|&nbsp;/gi, '').trim()) return false
  }
  return true
}
