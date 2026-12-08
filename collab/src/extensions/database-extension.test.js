import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as Y from 'yjs'
import { DatabaseExtension } from './database-extension.js'
import { readNoteContent } from '../notes/note-doc.js'

const p = (text, blockId) => ({
  type: 'paragraph',
  ...(blockId && { attrs: { blockId } }),
  content: [{ type: 'text', text }],
})
const body = (...blocks) => JSON.stringify({ type: 'doc', content: blocks })

/** The api's note RPCs (api/internal/grpc/server.go) over one in-memory note. */
function fakeDb(content, title = 'T') {
  const key = (n) => JSON.stringify([n.title, n.content])
  const db = {
    note: { id: 'n1', title, content },
    saved: null,
    noteWrites: 0,
    async findNote() {
      return { ...db.note }
    },
    async findNoteWithState() {
      const { saved } = db
      return { ...db.note, state: saved?.state ?? null, stateStale: !!saved && saved.key !== key(db.note) }
    },
    async saveNoteState(_id, { title, content, state }) {
      if (db.saved?.key === key({ title, content })) return false
      db.saved = { state, key: key({ title, content }) }
      return true
    },
    async updateNote(_id, { title, content, state }) {
      db.noteWrites++
      db.note = { ...db.note, title, content }
      if (state) db.saved = { state, key: key(db.note) }
    },
  }
  return db
}

const open = async (db) => {
  const document = new Y.Doc()
  await new DatabaseExtension({ db }).onLoadDocument({ documentName: 'note:n1', document })
  return document
}
const store = (db, document) => new DatabaseExtension({ db }).onStoreDocument({ documentName: 'note:n1', document })
const sync = (a, b) => {
  Y.applyUpdate(a, Y.encodeStateAsUpdate(b))
  Y.applyUpdate(b, Y.encodeStateAsUpdate(a))
}
const tab = (room) => {
  const doc = new Y.Doc()
  sync(doc, room)
  return doc
}
const texts = (doc) => JSON.parse(readNoteContent(doc)).content.map((b) => b.content?.[0].text ?? '')
const edit = (doc, index, html) => {
  const id = doc.getMap('meta').get('rootIds')[index]
  doc.getMap('blocks').set(id, { ...doc.getMap('blocks').get(id), html })
}

test('a tab that reconnects after the room was reloaded does not duplicate the note', async () => {
  const db = fakeDb(body(p('a'), p('b')))
  const client = tab(await open(db))
  const reloaded = await open(db)
  sync(client, reloaded)
  assert.deepEqual(texts(reloaded), ['a', 'b'])
  assert.deepEqual(texts(client), ['a', 'b'])
  assert.equal(db.noteWrites, 0, 'opening a note must not count as editing it')
})

test('edits made while disconnected survive the reload, whichever client id is higher', async () => {
  for (let i = 0; i < 20; i++) {
    const db = fakeDb(body(p('a', 'b1'), p('b', 'b2')))
    const room = await open(db)
    const client = tab(room)
    edit(room, 1, 'b saved')
    await store(db, room)
    edit(client, 0, 'a offline')
    const reloaded = await open(db)
    sync(client, reloaded)
    assert.deepEqual(texts(reloaded), ['a offline', 'b saved'])
  }
})

test('a block deleted before the reload does not come back', async () => {
  const db = fakeDb(body(p('a'), p('b')))
  const room = await open(db)
  const client = tab(room)
  const [keep, gone] = room.getMap('meta').get('rootIds')
  room.getMap('blocks').delete(gone)
  room.getMap('meta').set('rootIds', [keep])
  await store(db, room)
  const reloaded = await open(db)
  sync(client, reloaded)
  assert.deepEqual(texts(reloaded), ['a'])
})

test('content written through the API while the room was closed replaces the old blocks', async () => {
  const db = fakeDb(body(p('a'), p('b')))
  const client = tab(await open(db))
  db.note = { ...db.note, title: 'New', content: body(p('from api')) }
  const reloaded = await open(db)
  assert.equal(reloaded.getMap('meta').get('title'), 'New')
  sync(client, reloaded)
  assert.deepEqual(texts(reloaded), ['from api'])
  assert.deepEqual(texts(await open(db)), ['from api'])
})

test('an API write that keeps block ids leaves untouched blocks mergeable', async () => {
  const db = fakeDb(body(p('a', 'b1'), p('b', 'b2')))
  const client = tab(await open(db))
  edit(client, 0, 'a offline')
  db.note = { ...db.note, content: body(p('a', 'b1'), p('b api', 'b2')) }
  const reloaded = await open(db)
  sync(client, reloaded)
  assert.deepEqual(texts(reloaded), ['a offline', 'b api'])
})

test('two servers opening a note at once share one state', async () => {
  const db = fakeDb(body(p('a')))
  const [one, two] = await Promise.all([open(db), open(db)])
  sync(one, two)
  assert.deepEqual(texts(one), ['a'])
  db.note = { ...db.note, content: body(p('api')) }
  const [three, four] = await Promise.all([open(db), open(db)])
  sync(three, four)
  assert.deepEqual(texts(three), ['api'])
})

test('an unreadable stored state falls back to the note content', async () => {
  const db = fakeDb(body(p('a')))
  db.saved = { state: new Uint8Array([9, 9, 9]), key: JSON.stringify(['T', db.note.content]) }
  assert.deepEqual(texts(await open(db)), ['a'])
})

test('a room that cannot be loaded is refused instead of opened empty', async () => {
  const fail = async () => {
    throw new Error('api down')
  }
  for (const [name, db] of [
    ['note:n1', { findNote: fail, findNoteWithState: fail }],
    ['spreadsheet:v1', { findView: fail }],
    ['whiteboard:v1', { findView: async () => ({ data: '{}' }), findViewObjectsByViewId: fail }],
  ]) {
    const load = new DatabaseExtension({ db }).onLoadDocument({ documentName: name, document: new Y.Doc() })
    await assert.rejects(load, /api down/, name)
  }
})
