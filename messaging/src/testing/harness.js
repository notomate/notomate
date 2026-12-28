import { spawn } from 'node:child_process'
import { createHmac } from 'node:crypto'
import { once } from 'node:events'
import { createServer } from 'node:net'
import { fileURLToPath } from 'node:url'
import grpc from '@grpc/grpc-js'
import jwt from 'jsonwebtoken'
import { io } from 'socket.io-client'

export const SECRET = 'test-secret'
// As the api derives it, api/internal/grpc/internal_auth.go.
const INTERNAL_TOKEN = createHmac('sha256', SECRET).update('internal-grpc').digest('hex')
const TIMEOUT_MS = 5000
const ENTRY = fileURLToPath(new URL('../index.js', import.meta.url))

export const cookie = (userId, { secret = SECRET, ...options } = {}) => ({
  cookie: `token=${jwt.sign({ id: userId, stamp: 'current' }, secret, { expiresIn: '1h', ...options })}`,
})
export const bearer = (key) => ({ authorization: `Bearer ${key}` })

const grpcError = (code, details) => Object.assign(new Error(details), { code, details })

/** The api's MessagingService (api/internal/grpc/messaging_service.go) over in-memory data. */
async function startFakeApi() {
  const users = {
    alice: { name: 'Alice', disabled: false },
    bob: { name: 'Bob', disabled: false },
    outsider: { name: 'Outsider', disabled: false },
    disabled: { name: 'Disabled', disabled: true },
  }
  // An unknown, malformed or expired key all come back as { valid: false }.
  const keys = { 'alice-key': 'alice', 'outsider-key': 'outsider', 'disabled-key': 'disabled' }
  const channels = {
    general: { workspace_id: 'w1', name: 'general' },
    random: { workspace_id: 'w1', name: 'random' },
    foreign: { workspace_id: 'w2', name: 'foreign' },
  }
  const members = { w1: ['alice', 'bob', 'disabled'], w2: ['outsider'] }
  const messages = []

  const api = { calls: [], failing: new Set(), members, messages }
  const isMember = (userId, workspaceId) => (members[workspaceId] ?? []).includes(userId)
  const present = (message) => ({ ...message, created_by_name: users[message.created_by].name })

  const methods = {
    GetUser: ({ id }) => (users[id] ? { found: true, id, session_stamp: 'current', ...users[id] } : { found: false }),
    ValidateAPIKey: ({ key }) => {
      const id = keys[key]
      return id ? { valid: true, user_id: id, user_name: users[id].name, disabled: users[id].disabled } : { valid: false }
    },
    IsWorkspaceMember: ({ user_id, workspace_id }) => ({ is_member: isMember(user_id, workspace_id) }),
    GetChannel: ({ id }) => (channels[id] ? { found: true, id, ...channels[id] } : { found: false }),
    CreateMessage: ({ workspace_id, channel_id, body, user_id }) => {
      if (channels[channel_id]?.workspace_id !== workspace_id) throw grpcError(grpc.status.NOT_FOUND, 'channel not found')
      if (!isMember(user_id, workspace_id)) throw grpcError(grpc.status.PERMISSION_DENIED, 'not a workspace member')
      if (!body?.trim()) throw grpcError(grpc.status.INVALID_ARGUMENT, 'body is required')
      const message = { id: `m${messages.length + 1}`, channel_id, body, edited: false, created_by: user_id }
      messages.push(message)
      return present(message)
    },
    UpdateMessage: ({ channel_id, message_id, body, user_id }) => {
      const message = messages.find((m) => m.id === message_id && m.channel_id === channel_id)
      if (!message) throw grpcError(grpc.status.NOT_FOUND, 'message not found')
      if (message.created_by !== user_id) throw grpcError(grpc.status.PERMISSION_DENIED, 'not the author')
      if (!body?.trim()) throw grpcError(grpc.status.INVALID_ARGUMENT, 'body is required')
      Object.assign(message, { body, edited: true })
      return present(message)
    },
    NotifyRoomCreated: () => ({}),
    NotifyClientConnected: () => ({}),
    NotifyClientDisconnected: () => ({}),
  }

  const serialize = (value) => Buffer.from(JSON.stringify(value))
  const deserialize = (buffer) => JSON.parse(buffer.toString())
  const definition = {}
  const handlers = {}
  for (const [name, method] of Object.entries(methods)) {
    definition[name] = {
      path: `/messaging.MessagingService/${name}`,
      requestStream: false,
      responseStream: false,
      requestSerialize: serialize,
      requestDeserialize: deserialize,
      responseSerialize: serialize,
      responseDeserialize: deserialize,
    }
    handlers[name] = ({ request, metadata }, callback) => {
      api.calls.push({ name, request })
      try {
        if (metadata.get('x-internal-token')[0] !== INTERNAL_TOKEN) throw grpcError(grpc.status.UNAUTHENTICATED, 'internal token required')
        if (api.failing.has(name)) throw grpcError(grpc.status.INTERNAL, `${name} failed`)
        // Every request field is a Go string, so the api's codec refuses other types.
        if (Object.values(request).some((v) => v != null && typeof v !== 'string')) {
          throw grpcError(grpc.status.INTERNAL, 'cannot unmarshal request')
        }
        callback(null, method(request))
      } catch (err) {
        callback(err)
      }
    }
  }

  const server = new grpc.Server()
  server.addService(definition, handlers)
  const port = await new Promise((resolve, reject) => {
    server.bindAsync('127.0.0.1:0', grpc.ServerCredentials.createInsecure(), (err, bound) =>
      err ? reject(err) : resolve(bound)
    )
  })
  api.address = `127.0.0.1:${port}`
  api.close = () => server.forceShutdown()
  return api
}

async function freePort() {
  const server = createServer().listen(0, '127.0.0.1')
  await once(server, 'listening')
  const { port } = server.address()
  server.close()
  await once(server, 'close')
  return port
}

/** Polls until check() is truthy; for effects with no event to await. */
export async function eventually(check, what) {
  const deadline = Date.now() + TIMEOUT_MS
  while (Date.now() < deadline) {
    const value = check()
    if (value) return value
    await new Promise((resolve) => setTimeout(resolve, 10))
  }
  throw new Error(`timed out waiting for ${what}`)
}

/**
 * Runs the real service (src/index.js) in its own process against a fake api,
 * so a test also sees it crash. Everything is torn down with the test `t`.
 */
export async function startService(t) {
  const sockets = []
  let child
  const api = await startFakeApi()
  t.after(async () => {
    for (const socket of sockets) socket.disconnect()
    if (child && child.exitCode === null && child.signalCode === null) {
      child.kill('SIGKILL')
      await once(child, 'exit')
    }
    api.close()
  })

  const port = await freePort()
  const url = `http://127.0.0.1:${port}`
  child = spawn(process.execPath, [ENTRY], {
    env: { ...process.env, PORT: String(port), GRPC_ADDR: api.address, APP_SECRET: SECRET },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  let output = ''
  child.stdout.on('data', (chunk) => { output += chunk })
  child.stderr.on('data', (chunk) => { output += chunk })
  await eventually(() => {
    if (child.exitCode !== null) throw new Error(`the service exited on startup:\n${output}`)
    return output.includes('listening on')
  }, 'the service to listen')

  /** Opens a socket; rejects with the server's reason when it is refused. */
  function connect(headers, channelId = 'general') {
    const socket = io(url, {
      transports: ['websocket'],
      forceNew: true,
      reconnection: false,
      timeout: TIMEOUT_MS,
      extraHeaders: headers,
      auth: channelId === undefined ? {} : { channelId },
    })
    sockets.push(socket)
    const events = []
    socket.onAny((name, payload) => events.push({ name, payload }))
    const client = {
      socket,
      received: (name) => events.filter((e) => e.name === name).map((e) => e.payload),
      send: (event, payload) => socket.timeout(TIMEOUT_MS).emitWithAck(event, payload),
      waitFor: (name, match = () => true) =>
        eventually(() => client.received(name).find(match), `${name} on the client`),
    }
    return new Promise((resolve, reject) => {
      socket.once('connect', () => resolve(client))
      socket.once('connect_error', reject)
      // A service that dies mid-handshake closes the transport without a connect_error.
      socket.once('disconnect', (reason) => reject(new Error(`disconnected: ${reason}`)))
    })
  }

  return {
    api,
    connect,
    calls: (name) => api.calls.filter((c) => c.name === name).map((c) => c.request),
    broadcast: (body, secret = SECRET) =>
      fetch(`${url}/internal/broadcast`, {
        method: 'POST',
        headers: secret === null ? {} : { 'x-internal-secret': secret },
        body: typeof body === 'string' ? body : JSON.stringify(body),
      }),
  }
}
