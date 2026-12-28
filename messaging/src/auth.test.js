import { test } from 'node:test'
import assert from 'node:assert/strict'
import jwt from 'jsonwebtoken'

// auth.js reads the secret once, when it is imported.
const SECRET = 'test-secret'
process.env.APP_SECRET = SECRET
const { authenticateSocket } = await import('./auth.js')

const users = {
  alice: { id: 'alice', name: 'Alice', disabled: false, sessionStamp: 'current' },
  bob: { id: 'bob', name: 'Bob', disabled: false, sessionStamp: 'current' },
  disabled: { id: 'disabled', name: 'Disabled', disabled: true, sessionStamp: 'current' },
}
const db = {
  findUser: async (id) => users[id] ?? null,
  // The api answers "not valid" for unknown, malformed and expired keys alike.
  validateApiKey: async (key) => users[key.replace(/-key$/, '')] ?? null,
}

const authenticate = (headers, database = db) => authenticateSocket({ handshake: { headers } }, database)
const sign = (id, { secret = SECRET, stamp = 'current', ...options } = {}) => jwt.sign({ id, stamp }, secret, { expiresIn: '1h', ...options })

test('a valid JWT cookie identifies its user', async () => {
  assert.deepEqual(await authenticate({ cookie: `token=${sign('alice')}` }), { id: 'alice', name: 'Alice' })
})

test('the token is found among other cookies, and only under its exact name', async () => {
  assert.equal((await authenticate({ cookie: `theme=dark; token=${sign('alice')}; lang=en` })).id, 'alice')
  assert.equal(await authenticate({ cookie: `other_token=${sign('alice')}` }), null)
})

test('a valid API key identifies its user', async () => {
  assert.deepEqual(await authenticate({ authorization: 'Bearer alice-key' }), { id: 'alice', name: 'Alice' })
})

test('missing credentials are rejected', async () => {
  assert.equal(await authenticate({}), null)
  assert.equal(await authenticate(undefined), null)
  assert.equal(await authenticate({ cookie: 'theme=dark' }), null)
  assert.equal(await authenticate({ authorization: 'Basic YWxpY2U6cHc=' }), null)
})

test('an expired JWT is rejected', async () => {
  assert.equal(await authenticate({ cookie: `token=${sign('alice', { expiresIn: -1 })}` }), null)
})

test('a JWT that is malformed, unsigned or signed with another secret is rejected', async () => {
  assert.equal(await authenticate({ cookie: 'token=not-a-jwt' }), null)
  assert.equal(await authenticate({ cookie: `token=${sign('alice', { secret: 'other' })}` }), null)
  assert.equal(await authenticate({ cookie: `token=${jwt.sign({ id: 'alice' }, '', { algorithm: 'none' })}` }), null)
})

test('a session from before the password changed, or without a stamp, is rejected', async () => {
  assert.equal(await authenticate({ cookie: `token=${sign('alice', { stamp: 'old' })}` }), null)
  assert.equal(await authenticate({ cookie: `token=${jwt.sign({ id: 'alice' }, SECRET)}` }), null)
})

test('an API key the api does not accept is rejected', async () => {
  assert.equal(await authenticate({ authorization: 'Bearer unknown-key' }), null)
})

test('a deleted or disabled user is rejected even with valid credentials', async () => {
  assert.equal(await authenticate({ cookie: `token=${sign('deleted')}` }), null)
  assert.equal(await authenticate({ cookie: `token=${sign('disabled')}` }), null)
  assert.equal(await authenticate({ authorization: 'Bearer disabled-key' }), null)
})

test('an API key takes precedence over the cookie, with no fallback when it is rejected', async () => {
  const cookie = `token=${sign('alice')}`
  assert.equal((await authenticate({ authorization: 'Bearer bob-key', cookie })).id, 'bob')
  assert.equal(await authenticate({ authorization: 'Bearer unknown-key', cookie }), null)
})

test('a failed user lookup does not authenticate a cookie', async () => {
  const failing = { ...db, findUser: async () => { throw new Error('api down') } }
  assert.equal(await authenticate({ cookie: `token=${sign('alice')}` }, failing), null)
})
