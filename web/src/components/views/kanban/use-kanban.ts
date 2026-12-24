import { useMemo } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { createViewObject, deleteViewObject, getView, getViewObjects, updateView, updateViewObject } from "@/api/view"
import { toast } from "@/stores/toast"
import type { View, ViewObject } from "@/types/view"
import { applyChange, readBoard, withColumnOrder, type BoardChange } from "./board"

/** Columns and cards of a kanban, with changes shown at once and rolled back to the server's state on failure. */
export function useKanban(workspaceId: string, viewId: string) {
    const { t } = useTranslation()
    const queryClient = useQueryClient()
    const viewKey = ["view", workspaceId, viewId]
    const objectsKey = ["view-objects", workspaceId, viewId]
    const mutationKey = ["kanban", viewId]
    const enabled = !!workspaceId && !!viewId

    const viewQuery = useQuery({ queryKey: viewKey, queryFn: () => getView(workspaceId, viewId), enabled })
    const objectsQuery = useQuery({ queryKey: objectsKey, queryFn: () => getViewObjects(workspaceId, viewId), enabled })

    const columns = useMemo(() => readBoard(viewQuery.data, objectsQuery.data ?? []), [viewQuery.data, objectsQuery.data])

    // Refetch only after the last pending change, or an older answer would undo a newer one on screen.
    const settle = (key: string[]) => {
        if (queryClient.isMutating({ mutationKey }) === 1) return queryClient.invalidateQueries({ queryKey: key })
    }
    // Reverting would also undo what was just put in the cache.
    const cancelRefetch = (key: string[]) => queryClient.cancelQueries({ queryKey: key }, { revert: false })

    const boardMutation = useMutation({
        mutationKey,
        // One at a time per board, so quick changes build on each other.
        scope: { id: `kanban-${viewId}` },
        // A column is saved with all its cards, so the change is made to the server's current
        // ones: what is on screen may lack cards that someone else added.
        mutationFn: async (change: BoardChange) => {
            const current = await getViewObjects(workspaceId, viewId)
            for (const { id, name, data } of applyChange(current, change).toSave) {
                await updateViewObject(workspaceId, viewId, id, { name, data })
            }
        },
        onError: () => toast.error(t("views.objectUpdatedError")),
        onSettled: () => settle(objectsKey),
    })

    const changeBoard = (change: BoardChange) => {
        // Before mutate(), whose callbacks run too late to keep a dropped card from jumping back for a frame.
        queryClient.setQueryData<ViewObject[]>(objectsKey, (objects) => objects && applyChange(objects, change).next)
        cancelRefetch(objectsKey)
        boardMutation.mutate(change)
    }

    const orderMutation = useMutation({
        mutationKey,
        scope: { id: `kanban-${viewId}` },
        mutationFn: (data: string) => updateView(workspaceId, viewId, { data }),
        onError: () => toast.error(t("views.objectUpdatedError")),
        onSettled: () => settle(viewKey),
    })

    const orderColumns = (ids: string[]) => {
        const data = withColumnOrder(viewQuery.data, ids)
        queryClient.setQueryData<View>(viewKey, (view) => view && { ...view, data })
        cancelRefetch(viewKey)
        orderMutation.mutate(data)
    }

    const addColumn = useMutation({
        mutationKey,
        mutationFn: ({ name, color }: { name: string; color?: string }) =>
            createViewObject(workspaceId, viewId, { name, type: "kanban_column", data: JSON.stringify({ color }) }),
        onSuccess: (created) => {
            queryClient.setQueryData<ViewObject[]>(objectsKey, (objects) => objects && [...objects, created])
        },
        onError: () => toast.error(t("views.objectCreatedError")),
        onSettled: () => settle(objectsKey),
    })

    const removeColumn = useMutation({
        mutationKey,
        mutationFn: (id: string) => deleteViewObject(workspaceId, viewId, id),
        onSuccess: (_, id) => {
            queryClient.setQueryData<ViewObject[]>(objectsKey, (objects) => objects?.filter((o) => o.id !== id))
        },
        onError: () => toast.error(t("views.objectDeletedError")),
        onSettled: () => settle(objectsKey),
    })

    return {
        columns,
        isLoading: viewQuery.isLoading || objectsQuery.isLoading,
        isError: (viewQuery.isError && !viewQuery.data) || (objectsQuery.isError && !objectsQuery.data),
        refetch: () => { viewQuery.refetch(); objectsQuery.refetch() },
        changeBoard,
        orderColumns,
        addColumn,
        removeColumn,
    }
}
