import { useMemo } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { createViewObject, deleteViewObject, getView, getViewObjects, updateView, updateViewObject } from "@/api/view"
import { toast } from "@/stores/toast"
import type { Tier, TierCardData, View, ViewObject } from "@/types/view"
import { readCards, readTiers } from "./tiers"

const PAGE_SIZE = 200

const getAllCards = async (workspaceId: string, viewId: string) => {
    const all: ViewObject[] = []
    for (let page = 1; ; page++) {
        const objects = await getViewObjects(workspaceId, viewId, page, PAGE_SIZE, "tier_card")
        all.push(...objects)
        if (objects.length < PAGE_SIZE) return all
    }
}

export interface CardChange {
    id: string
    title?: string
    data: TierCardData
}

/** Tiers and cards of a tier list, with changes shown at once and rolled back to the server's state on failure. */
export function useTierList(workspaceId: string, viewId: string) {
    const { t } = useTranslation()
    const queryClient = useQueryClient()
    const viewKey = ["view", workspaceId, viewId]
    const cardsKey = ["view-objects", workspaceId, viewId]
    const mutationKey = ["tier-list", viewId]
    const enabled = !!workspaceId && !!viewId

    const viewQuery = useQuery({ queryKey: viewKey, queryFn: () => getView(workspaceId, viewId), enabled })
    const cardsQuery = useQuery({ queryKey: cardsKey, queryFn: () => getAllCards(workspaceId, viewId), enabled })

    const tiers = useMemo(() => readTiers(viewQuery.data), [viewQuery.data])
    const cards = useMemo(() => readCards(cardsQuery.data ?? []), [cardsQuery.data])

    // Refetch only after the last pending change, or an older answer would undo a newer one on screen.
    const settle = (key: string[]) => {
        if (queryClient.isMutating({ mutationKey }) === 1) return queryClient.invalidateQueries({ queryKey: key })
    }

    const saveTiers = useMutation({
        mutationKey,
        mutationFn: (next: Tier[]) => updateView(workspaceId, viewId, { data: JSON.stringify({ tiers: next }) }),
        onMutate: async (next) => {
            await queryClient.cancelQueries({ queryKey: viewKey })
            queryClient.setQueryData<View>(viewKey, (v) => v && { ...v, data: JSON.stringify({ tiers: next }) })
        },
        onError: () => toast.error(t("views.objectUpdatedError")),
        onSettled: () => settle(viewKey),
    })

    const updateCards = useMutation({
        mutationKey,
        // One at a time per list, so two quick moves of a card reach the server in order.
        scope: { id: `tier-list-${viewId}` },
        mutationFn: (changes: CardChange[]) =>
            Promise.all(changes.map((c) => updateViewObject(workspaceId, viewId, c.id, { name: c.title, data: JSON.stringify(c.data) }))),
        onMutate: async (changes) => {
            const byId = new Map(changes.map((c) => [c.id, c]))
            queryClient.setQueryData<ViewObject[]>(cardsKey, (objects) => objects?.map((o) => {
                const change = byId.get(o.id)
                return change ? { ...o, name: change.title ?? o.name, data: JSON.stringify(change.data) } : o
            }))
            await queryClient.cancelQueries({ queryKey: cardsKey })
        },
        onError: () => toast.error(t("views.objectUpdatedError")),
        onSettled: () => settle(cardsKey),
    })

    const addCard = useMutation({
        mutationKey,
        mutationFn: (card: { title: string; data: TierCardData }) =>
            createViewObject(workspaceId, viewId, { name: card.title, type: "tier_card", data: JSON.stringify(card.data) }),
        onSuccess: (created) => {
            queryClient.setQueryData<ViewObject[]>(cardsKey, (objects) => objects && [...objects, created])
        },
        onError: () => toast.error(t("views.objectCreatedError")),
        onSettled: () => settle(cardsKey),
    })

    const removeCard = useMutation({
        mutationKey,
        mutationFn: (id: string) => deleteViewObject(workspaceId, viewId, id),
        onSuccess: (_, id) => {
            queryClient.setQueryData<ViewObject[]>(cardsKey, (objects) => objects?.filter((o) => o.id !== id))
        },
        onError: () => toast.error(t("views.objectDeletedError")),
        onSettled: () => settle(cardsKey),
    })

    return {
        tiers,
        cards,
        isLoading: viewQuery.isLoading || cardsQuery.isLoading,
        isError: (viewQuery.isError && !viewQuery.data) || (cardsQuery.isError && !cardsQuery.data),
        refetch: () => { viewQuery.refetch(); cardsQuery.refetch() },
        saveTiers,
        updateCards,
        addCard,
        removeCard,
    }
}
