import grpc from '@grpc/grpc-js'
import { INTERNAL_TOKEN } from '../app-secret.js'

const serialize = (value) => Buffer.from(JSON.stringify(value))
const deserialize = (buffer) => JSON.parse(buffer.toString())

function makeMethod(path) {
  return {
    path,
    requestStream: false,
    responseStream: false,
    requestSerialize: serialize,
    requestDeserialize: deserialize,
    responseSerialize: serialize,
    responseDeserialize: deserialize,
  }
}

// Go's encoding/json carries []byte as base64.
const toBase64 = (bytes) => Buffer.from(bytes).toString('base64')

const toNote = (res) => ({
  id: res.id,
  title: res.title,
  content: res.content,
  visibility: res.visibility,
  workspace_id: res.workspace_id,
  created_by: res.created_by,
})

const METHODS = {
  GetUser:             '/collab.CollabService/GetUser',
  ValidateAPIKey:      '/collab.CollabService/ValidateAPIKey',
  IsWorkspaceMember:   '/collab.CollabService/IsWorkspaceMember',
  GetNote:             '/collab.CollabService/GetNote',
  GetView:             '/collab.CollabService/GetView',
  UpdateNote:          '/collab.CollabService/UpdateNote',
  SaveNoteState:       '/collab.CollabService/SaveNoteState',
  UpdateViewData:      '/collab.CollabService/UpdateViewData',
  GetViewObjects:      '/collab.CollabService/GetViewObjects',
  CreateViewObject:    '/collab.CollabService/CreateViewObject',
  UpdateViewObject:    '/collab.CollabService/UpdateViewObject',
  DeleteViewObject:    '/collab.CollabService/DeleteViewObject',
}

// Fits a large note plus its Yjs document; the api sets the same limit for requests.
const MAX_MESSAGE_SIZE = 32 * 1024 * 1024

function createGrpcClient(address) {
  const rawClient = new grpc.Client(address, grpc.credentials.createInsecure(), {
    'grpc.max_receive_message_length': MAX_MESSAGE_SIZE,
  })

  const metadata = new grpc.Metadata()
  metadata.set('x-internal-token', INTERNAL_TOKEN)

  function call(methodPath, request) {
    return new Promise((resolve, reject) => {
      const method = makeMethod(methodPath)
      rawClient.makeUnaryRequest(
        method.path,
        method.requestSerialize,
        method.responseDeserialize,
        request,
        metadata,
        (err, response) => {
          // Hocuspocus passes `reason` on to the client, which then retries instead of
          // taking a failed call for a denied one (web/src/lib/collab-retry.ts).
          if (err) reject(Object.assign(err, { reason: 'unavailable' }))
          else resolve(response)
        }
      )
    })
  }

  /**
   * Returns a db-compatible interface used by auth-extension and database-extension.
   * All methods are async and mirror the old SQLite/Postgres db API.
   */
  return {
    // --- auth-extension ---

    async findUser(id) {
      const res = await call(METHODS.GetUser, { id })
      return res.found ? { id: res.id, name: res.name, disabled: res.disabled, sessionStamp: res.session_stamp } : null
    },

    async validateApiKey(key) {
      const res = await call(METHODS.ValidateAPIKey, { key })
      return res.valid ? { id: res.user_id, name: res.user_name, disabled: res.disabled, scope: res.scope || '' } : null
    },

    async isWorkspaceMember(userId, workspaceId) {
      const res = await call(METHODS.IsWorkspaceMember, { user_id: userId, workspace_id: workspaceId })
      return res.is_member
    },

    async findNote(id) {
      const res = await call(METHODS.GetNote, { id })
      return res.found ? toNote(res) : null
    },

    async findView(id) {
      const res = await call(METHODS.GetView, { id })
      return res.found
        ? {
            id: res.id,
            data: res.data,
            visibility: res.visibility,
            workspace_id: res.workspace_id,
            created_by: res.created_by,
          }
        : null
    },

    // --- database-extension ---

    /** The note plus `state`, its room's saved Yjs document or null; see loadNote. */
    async findNoteWithState(id) {
      const res = await call(METHODS.GetNote, { id, with_state: true })
      if (!res.found) return null
      return {
        ...toNote(res),
        state: res.state ? new Uint8Array(Buffer.from(res.state, 'base64')) : null,
        stateStale: !!res.state_stale,
      }
    },

    /** Returns false when the note already has a state for this title and content. */
    async saveNoteState(id, { title, content, state }) {
      const res = await call(METHODS.SaveNoteState, { id, title, content, state: toBase64(state) })
      return res.saved
    },

    async updateNote(id, { title, content, updated_at, updated_by, state }) {
      await call(METHODS.UpdateNote, { id, title, content, updated_at, updated_by, state: toBase64(state) })
    },

    async updateViewData(id, data, updated_at) {
      await call(METHODS.UpdateViewData, { id, data, updated_at })
    },

    async findViewObjectsByViewId(viewId) {
      const res = await call(METHODS.GetViewObjects, { view_id: viewId })
      return res.objects || []
    },

    async createViewObject({ id, view_id, name, type, data, created_by, updated_by, created_at, updated_at }) {
      await call(METHODS.CreateViewObject, {
        object: { id, view_id, name, type, data, created_by, updated_by, created_at, updated_at },
      })
    },

    async updateViewObject(id, { name, type, data, updated_by, updated_at }) {
      await call(METHODS.UpdateViewObject, { id, name, type, data, updated_by, updated_at })
    },

    async deleteViewObject(id) {
      await call(METHODS.DeleteViewObject, { id })
    },

    close() {
      rawClient.close()
    },
  }
}

export { createGrpcClient }
