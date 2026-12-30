import { useQuery } from "@tanstack/react-query"
import type { TFunction } from "i18next"
import { Folder, LayoutGrid, MessageSquare, Trash2, Workflow, type LucideIcon } from "lucide-react"
import { getNotes, type NoteData } from "@/api/note"

/** The workspace's section pages, in the order every menu lists them. */
export const workspaceLinks = (workspaceId: string, t: TFunction): { to: string, label: string, icon: LucideIcon }[] => {
    const base = `/workspaces/${workspaceId}`
    return [
        { to: `${base}/files`, label: t("menu.files"), icon: Folder },
        { to: `${base}/views`, label: t("menu.views"), icon: LayoutGrid },
        { to: `${base}/workflows`, label: t("menu.workflows"), icon: Workflow },
        { to: `${base}/messaging`, label: t("menu.messaging"), icon: MessageSquare },
        { to: `${base}/trash`, label: t("menu.trash"), icon: Trash2 },
    ]
}

/** Pinned notes fetched for the count; a full page shows as "N+". */
const PINNED_COUNT_LIMIT = 100

/** How many notes of the workspace are pinned, as shown on its Pinned item. */
export const usePinnedCount = (workspaceId: string, enabled = true) => {
    const { data: pinnedNotes = [] } = useQuery<NoteData[]>({
        queryKey: ['notes', workspaceId, 'pinned'],
        queryFn: () => getNotes(workspaceId, 1, PINNED_COUNT_LIMIT, "", undefined, undefined, true),
        enabled: enabled && !!workspaceId,
        refetchOnWindowFocus: false,
        staleTime: 0,
    })
    return pinnedNotes.length >= PINNED_COUNT_LIMIT ? `${PINNED_COUNT_LIMIT}+` : String(pinnedNotes.length)
}
