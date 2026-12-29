import { useCallback, useEffect, useRef, useState } from 'react'
import { HocuspocusProvider } from '@hocuspocus/provider'
import * as Y from 'yjs'
import { retryWhenUnavailable } from '@/lib/collab-retry'
import { isCanvasObject, type Scene, type SceneObject } from '@/components/views/whiteboard/tools/types'

interface UseWhiteboardCollabOptions {
  viewId: string
  workspaceId: string
  enabled: boolean
  isPublic?: boolean
}

type Stored = Omit<SceneObject, 'data'> & { data: unknown }

// Objects loaded by the server carry their data as a string. A stored value is
// never changed in place, so each one is parsed once and keeps its identity.
const parsed = new WeakMap<object, SceneObject>()

/** Reads one stored object; null when its data can't be used. */
export const parseSceneObject = (value: unknown): SceneObject | null => {
  if (!value || typeof value !== 'object') return null
  const known = parsed.get(value)
  if (known) return known
  const stored = value as Stored
  let data = stored.data
  if (typeof data === 'string') {
    try {
      data = JSON.parse(data)
    } catch {
      return null
    }
  }
  if (!data || typeof data !== 'object') return null
  const object = (data === stored.data ? stored : { ...stored, data }) as SceneObject
  parsed.set(value, object)
  return object
}

export interface SceneChange {
  set?: SceneObject[]
  remove?: string[]
  /** Changes in quick succession with the same key, such as dragging a slider, undo together. */
  merge?: string
}

export function useWhiteboardCollab(options: UseWhiteboardCollabOptions) {
  const { viewId, workspaceId, enabled, isPublic = false } = options

  const docRef = useRef<Y.Doc | null>(null)
  const undoManagerRef = useRef<Y.UndoManager | null>(null)
  const lastMergeRef = useRef<string | undefined>(undefined)
  const [provider, setProvider] = useState<HocuspocusProvider | null>(null)
  const [canUndo, setCanUndo] = useState(false)
  const [canRedo, setCanRedo] = useState(false)
  // Connected and up to date. The server rebuilds a room from the database once
  // everyone has left it, so edits made while disconnected could be lost.
  const [isConnected, setIsConnected] = useState(false)
  const [isInitialized, setIsInitialized] = useState(false)
  const [scene, setScene] = useState<Scene>(new Map())

  useEffect(() => {
    if (!enabled || !viewId) return
    if (!isPublic && !workspaceId) return

    const doc = new Y.Doc()
    const canvasObjects = doc.getMap('canvas-objects')
    const viewObjects = doc.getMap('view-objects')
    docRef.current = doc

    // Per-user undo history. Y.UndoManager only tracks transactions with a `null`
    // origin, i.e. this client's own edits — remote updates applied by the
    // provider are never undone. Every change is a step of its own unless it asks
    // to be merged, and merging stops after a pause of captureTimeout.
    const undoManager = new Y.UndoManager([canvasObjects, viewObjects], { captureTimeout: 1000 })
    undoManagerRef.current = undoManager
    const updateUndoState = () => {
      setCanUndo(undoManager.undoStack.length > 0)
      setCanRedo(undoManager.redoStack.length > 0)
    }
    undoManager.on('stack-item-added', updateUndoState)
    undoManager.on('stack-item-popped', updateUndoState)
    undoManager.on('stack-cleared', updateUndoState)

    const readScene = () => {
      const next: Scene = new Map()
      for (const map of [canvasObjects, viewObjects]) {
        map.forEach((value, key) => {
          const object = parseSceneObject(value)
          if (object) next.set(key, object)
        })
      }
      setScene(next)
    }

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
    const path = isPublic ? `/ws/public/views/${viewId}` : `/ws/views/${viewId}`

    const provider = new HocuspocusProvider({
      url: `${protocol}//${window.location.host}${path}`,
      name: `whiteboard:${viewId}`,
      document: doc,
      onDisconnect() {
        setIsConnected(false)
      },
      onSynced() {
        readScene()
        setIsConnected(true)
        setIsInitialized(true)
      },
    })
    retryWhenUnavailable(provider)
    setProvider(provider)

    canvasObjects.observe(readScene)
    viewObjects.observe(readScene)

    return () => {
      undoManager.destroy()
      undoManagerRef.current = null
      canvasObjects.unobserve(readScene)
      viewObjects.unobserve(readScene)
      provider.destroy()
      doc.destroy()
      docRef.current = null
      setProvider(null)
      setCanUndo(false)
      setCanRedo(false)
      setIsConnected(false)
      setIsInitialized(false)
      setScene(new Map())
    }
  }, [viewId, workspaceId, enabled, isPublic])

  /** Shares a change with everyone, as one step. */
  const apply = useCallback(({ set = [], remove = [], merge }: SceneChange) => {
    const doc = docRef.current
    if (isPublic || !doc || (set.length === 0 && remove.length === 0)) return
    if (!merge || merge !== lastMergeRef.current) undoManagerRef.current?.stopCapturing()
    lastMergeRef.current = merge
    const canvasObjects = doc.getMap('canvas-objects')
    const viewObjects = doc.getMap('view-objects')
    doc.transact(() => {
      set.forEach(o => (isCanvasObject(o) ? canvasObjects : viewObjects).set(o.id, o))
      remove.forEach(id => {
        canvasObjects.delete(id)
        viewObjects.delete(id)
      })
    })
  }, [isPublic])

  const undo = useCallback(() => {
    lastMergeRef.current = undefined
    if (!isPublic) undoManagerRef.current?.undo()
  }, [isPublic])

  const redo = useCallback(() => {
    if (!isPublic) undoManagerRef.current?.redo()
  }, [isPublic])

  return { provider, isConnected, isInitialized, scene, apply, undo, redo, canUndo, canRedo }
}
