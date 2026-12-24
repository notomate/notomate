import { test } from 'node:test'
import assert from 'node:assert/strict'
import { bearer, cookie, eventually, startService } from './testing/harness.js'

// ---------- Who may connect ----------

test('a member connects with a JWT cookie or an API key', async (t) => {
  const { connect } = await startService(t)
  await connect(cookie('alice'))
  await connect(bearer('alice-key'))
})

test('missing, invalid and expired credentials are refused before any channel lookup', async (t) => {
  const { connect, calls } = await startService(t)
  await assert.rejects(connect({}), /^Error: unauthorized$/)
  await assert.rejects(connect(cookie('alice', { expiresIn: -1 })), /^Error: unauthorized$/)
  await assert.rejects(connect(cookie('alice', { secret: 'other' })), /^Error: unauthorized$/)
  await assert.rejects(connect(bearer('expired-key')), /^Error: unauthorized$/)
  await assert.rejects(connect(cookie('disabled')), /^Error: unauthorized$/)
  await assert.rejects(connect(bearer('disabled-key')), /^Error: unauthorized$/)
  assert.deepEqual(calls('GetChannel'), [])
})

test('a channel in a workspace the user does not belong to is refused', async (t) => {
  const { connect, calls } = await startService(t)
  await assert.rejects(connect(cookie('alice'), 'foreign'), /^Error: forbidden$/)
  await assert.rejects(connect(cookie('outsider'), 'general'), /^Error: forbidden$/)
  await assert.rejects(connect(bearer('outsider-key'), 'general'), /^Error: forbidden$/)
  await connect(cookie('outsider'), 'foreign')
  await eventually(() => calls('NotifyClientConnected').length > 0, 'the accepted connection')
  assert.deepEqual(calls('NotifyClientConnected'), [{ channel_id: 'foreign', user_id: 'outsider' }])
})

test('a connection must name an existing channel', async (t) => {
  const { connect } = await startService(t)
  await assert.rejects(connect(cookie('alice'), ''), /^Error: channelId required$/)
  await assert.rejects(connect(cookie('alice'), 'missing'), /^Error: channel not found$/)
})

// ---------- Messages ----------

test('a sent message is stored as its sender and reaches everyone in the channel, sender included', async (t) => {
  const { connect, calls } = await startService(t)
  const alice = await connect(cookie('alice'))
  const bob = await connect(cookie('bob'))

  assert.deepEqual(await alice.send('message:send', { body: 'hello', user_id: 'bob' }), { ok: true })

  assert.deepEqual(calls('CreateMessage'), [
    { workspace_id: 'w1', channel_id: 'general', body: 'hello', user_id: 'alice' },
  ])
  const expected = {
    id: 'm1', channel_id: 'general', body: 'hello', edited: false, created_by: 'alice', created_by_name: 'Alice',
  }
  assert.deepEqual(await alice.waitFor('message:new'), expected)
  assert.deepEqual(await bob.waitFor('message:new'), expected)
})

test('a message stays in its own channel', async (t) => {
  const { connect, broadcast } = await startService(t)
  const alice = await connect(cookie('alice'), 'general')
  const bob = await connect(cookie('bob'), 'random')

  await alice.send('message:send', { body: 'for general' })
  // Sent afterwards, so once it arrives a leaked message would have arrived too.
  await broadcast({ channel_id: 'random', type: 'new', message: { body: 'for random' } })

  await bob.waitFor('message:new', (m) => m.body === 'for random')
  assert.deepEqual(bob.received('message:new'), [{ body: 'for random' }])
})

test('a message the api refuses is reported to its sender and not broadcast', async (t) => {
  const { api, connect } = await startService(t)
  const alice = await connect(cookie('alice'))
  const bob = await connect(cookie('bob'))

  assert.deepEqual(await alice.send('message:send', { body: '  ' }), { ok: false })
  assert.deepEqual(await alice.send('message:send', {}), { ok: false })
  api.members.w1 = ['bob']
  assert.deepEqual(await alice.send('message:send', { body: 'after removal' }), { ok: false })

  assert.deepEqual(await bob.send('message:send', { body: 'still here' }), { ok: true })
  await bob.waitFor('message:new')
  assert.deepEqual(bob.received('message:new').map((m) => m.body), ['still here'])
})

test('an author edits a message and the whole channel sees it', async (t) => {
  const { connect } = await startService(t)
  const alice = await connect(cookie('alice'))
  const bob = await connect(cookie('bob'))
  await alice.send('message:send', { body: 'helo' })

  assert.deepEqual(await alice.send('message:update', { messageId: 'm1', body: 'hello' }), { ok: true })

  for (const client of [alice, bob]) {
    const { id, body, edited } = await client.waitFor('message:updated')
    assert.deepEqual({ id, body, edited }, { id: 'm1', body: 'hello', edited: true })
  }
})

test("another user's message, or one from another channel, cannot be edited", async (t) => {
  const { api, connect } = await startService(t)
  const alice = await connect(cookie('alice'))
  const bob = await connect(cookie('bob'))
  const aliceElsewhere = await connect(cookie('alice'), 'random')
  await alice.send('message:send', { body: 'original' })

  assert.deepEqual(await bob.send('message:update', { messageId: 'm1', body: 'hijacked' }), { ok: false })
  assert.deepEqual(await aliceElsewhere.send('message:update', { messageId: 'm1', body: 'moved' }), { ok: false })

  assert.equal(api.messages[0].body, 'original')
  await alice.send('message:update', { messageId: 'm1', body: 'mine' })
  await bob.waitFor('message:updated')
  assert.deepEqual(bob.received('message:updated').map((m) => m.body), ['mine'])
})

// ---------- Presence and room lifecycle ----------

test('presence lists each online user once and drops them when their last tab closes', async (t) => {
  const { connect } = await startService(t)
  const online = (...ids) => ({ userIds }) => userIds.length === ids.length && ids.every((id) => userIds.includes(id))
  const alice = await connect(cookie('alice'))
  await alice.waitFor('presence:update', online('alice'))
  const tabs = [await connect(cookie('bob')), await connect(cookie('bob'))]
  await eventually(() => alice.received('presence:update').length === 3, 'three presence updates')
  assert.ok(online('alice', 'bob')(alice.received('presence:update').at(-1)))

  tabs[0].socket.disconnect()
  await eventually(() => alice.received('presence:update').length === 4, 'the first tab to close')
  assert.ok(online('alice', 'bob')(alice.received('presence:update').at(-1)))

  tabs[1].socket.disconnect()
  await eventually(() => alice.received('presence:update').length === 5, 'the second tab to close')
  assert.deepEqual(alice.received('presence:update').at(-1), { userIds: ['alice'] })
})

test('the api hears of every connection, but of a room only when its first client joins', async (t) => {
  const { connect, calls } = await startService(t)
  const alice = await connect(cookie('alice'))
  const bob = await connect(cookie('bob'))
  await eventually(() => calls('NotifyClientConnected').length === 2, 'both connections')
  assert.deepEqual(calls('NotifyRoomCreated'), [{ channel_id: 'general', user_id: 'alice' }])

  alice.socket.disconnect()
  bob.socket.disconnect()
  await eventually(() => calls('NotifyClientDisconnected').length === 2, 'both disconnections')
  assert.deepEqual(calls('NotifyClientDisconnected').map((c) => c.user_id).sort(), ['alice', 'bob'])

  await connect(cookie('bob'))
  await eventually(() => calls('NotifyRoomCreated').length === 2, 'the emptied room to be created again')
})

test('a failing lifecycle notification does not affect the chat', async (t) => {
  const { api, connect } = await startService(t)
  for (const name of ['NotifyRoomCreated', 'NotifyClientConnected', 'NotifyClientDisconnected']) api.failing.add(name)
  const alice = await connect(cookie('alice'))
  assert.deepEqual(await alice.send('message:send', { body: 'hi' }), { ok: true })
})

// ---------- /internal/broadcast ----------

test('the api broadcasts REST changes to the channel', async (t) => {
  const { connect, broadcast } = await startService(t)
  const alice = await connect(cookie('alice'))
  for (const type of ['new', 'updated', 'deleted']) {
    const res = await broadcast({ channel_id: 'general', type, message: { id: 'm9' } })
    assert.equal(res.status, 204)
    assert.deepEqual(await alice.waitFor(`message:${type}`), { id: 'm9' })
  }
})

test('a broadcast without the internal secret is refused, and a malformed one answered with 400', async (t) => {
  const { connect, broadcast } = await startService(t)
  const alice = await connect(cookie('alice'))
  const forged = { channel_id: 'general', type: 'new', message: { id: 'forged' } }
  assert.equal((await broadcast(forged, null)).status, 401)
  assert.equal((await broadcast(forged, 'wrong')).status, 401)
  assert.equal((await broadcast('{not json')).status, 400)

  await broadcast({ channel_id: 'general', type: 'new', message: { id: 'real' } })
  await alice.waitFor('message:new')
  assert.deepEqual(alice.received('message:new'), [{ id: 'real' }])
})

// ---------- Known bugs ----------
// Each of these ends in an unhandled promise rejection, which stops the Node
// process and so disconnects every user of every channel. The expectations are
// the correct behaviour; drop `todo` once src/index.js is fixed.

const CRASH = 'BUG: an unhandled rejection stops the whole service'

/** Bob is chatting while something goes wrong elsewhere; his chat must go on. */
async function assertStillServing(bob) {
  await new Promise((resolve) => setTimeout(resolve, 200))
  assert.ok(bob.socket.connected, 'the service went down and disconnected everyone')
  assert.deepEqual(await bob.send('message:send', { body: 'still here' }), { ok: true })
}

for (const [name, headers] of [
  ['ValidateAPIKey', bearer('alice-key')],
  ['GetChannel', cookie('alice')],
  ['IsWorkspaceMember', cookie('alice')],
]) {
  test(`a failing ${name} call refuses that connection only`, { todo: CRASH }, async (t) => {
    const { api, connect } = await startService(t)
    const bob = await connect(cookie('bob'))
    api.failing.add(name)
    await assert.rejects(connect(headers))
    await assertStillServing(bob)
  })
}

test('a channelId that is not a string refuses that connection only', { todo: CRASH }, async (t) => {
  const { connect } = await startService(t)
  const bob = await connect(cookie('bob'))
  // The outsider shares no workspace with Bob: any account can do this.
  await assert.rejects(connect(cookie('outsider'), { not: 'a string' }))
  await assertStillServing(bob)
})

for (const event of ['message:send', 'message:update']) {
  test(`a null ${event} payload harms nobody else`, { todo: CRASH }, async (t) => {
    const { connect } = await startService(t)
    const bob = await connect(cookie('bob'))
    const alice = await connect(cookie('alice'))
    alice.socket.emit(event, null)
    await assertStillServing(bob)
  })

  test(`a ${event} acknowledgement that is not a function harms nobody else`, { todo: CRASH }, async (t) => {
    const { connect } = await startService(t)
    const bob = await connect(cookie('bob'))
    const alice = await connect(cookie('alice'))
    alice.socket.emit(event, { messageId: 'm1', body: 'hi' }, 'not a function')
    await assertStillServing(bob)
  })
}
