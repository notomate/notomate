import { Link } from "react-router-dom"
import { useTranslation } from "react-i18next"
import { useQuery } from "@tanstack/react-query"
import { Edit, Folder, LayoutGrid, MessageSquare, Pin, Settings, Workflow, type LucideIcon } from "lucide-react"
import { getNotes, NoteData } from "@/api/note"
import useCreateNote from "@/hooks/use-create-note"
import { cn } from "@/lib/utils"
import { useWorkspaceStore } from "@/stores/workspace"

/** Pinned notes fetched for the count; a full page shows as "N+". */
const PINNED_COUNT_LIMIT = 100

/** A bordered tile; from `lg` a plain row like the settings page's sections. */
const itemClass = (active = false) => cn(
    "flex items-center gap-2 lg:gap-2.5 px-3 py-2 rounded-lg text-sm text-start transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 disabled:opacity-50 max-lg:border",
    active
        ? "max-lg:border-blue-300 max-lg:dark:border-blue-700 max-lg:bg-blue-50 max-lg:dark:bg-blue-900/30 max-lg:text-blue-700 max-lg:dark:text-blue-300 max-lg:hover:bg-blue-100 max-lg:dark:hover:bg-blue-900/50 lg:bg-neutral-200/70 lg:dark:bg-neutral-700 lg:font-medium lg:text-heading"
        : "max-lg:border-neutral-200 max-lg:dark:border-neutral-700 max-lg:bg-white max-lg:dark:bg-neutral-900 max-lg:text-gray-700 max-lg:dark:text-gray-200 max-lg:hover:bg-neutral-100 lg:text-muted-foreground lg:hover:bg-neutral-200/40 dark:hover:bg-neutral-800",
)

interface WorkspaceHomeHeaderProps {
    workspaceId: string
    /** Whether the note list shows only pinned notes. */
    pinnedOnly: boolean
    onPinnedOnlyChange: (pinnedOnly: boolean) => void
}

/**
 * The workspace home's name with a settings icon, New note, links to the workspace's
 * other pages, and a Pinned button that narrows the note list to pinned notes.
 * Tiles above the notes; from `lg` a list in the column beside them.
 */
const WorkspaceHomeHeader = ({ workspaceId, pinnedOnly, onPinnedOnlyChange }: WorkspaceHomeHeaderProps) => {
    const { t } = useTranslation()
    const { getWorkspaceById } = useWorkspaceStore()
    const workspaceName = getWorkspaceById(workspaceId)?.name
    const { handleCreateNote, isPending: isCreatingNote } = useCreateNote(workspaceId)

    const { data: pinnedNotes = [] } = useQuery<NoteData[]>({
        queryKey: ['notes', workspaceId, 'pinned'],
        queryFn: () => getNotes(workspaceId, 1, PINNED_COUNT_LIMIT, "", undefined, undefined, true),
        enabled: !!workspaceId,
        refetchOnWindowFocus: false,
        staleTime: 0,
    })
    const pinnedCount = pinnedNotes.length >= PINNED_COUNT_LIMIT ? `${PINNED_COUNT_LIMIT}+` : String(pinnedNotes.length)

    const base = `/workspaces/${workspaceId}`
    const links: { to: string, label: string, icon: LucideIcon }[] = [
        { to: `${base}/files`, label: t("menu.files"), icon: Folder },
        { to: `${base}/views`, label: t("menu.views"), icon: LayoutGrid },
        { to: `${base}/workflows`, label: t("menu.workflows"), icon: Workflow },
        { to: `${base}/messaging`, label: t("menu.messaging"), icon: MessageSquare },
    ]

    return (
        <div className="px-4 pt-4 lg:pe-0 lg:pb-4">
            {/* Below lg the name and settings link live in the mobile top bar. */}
            <div className="hidden lg:flex items-center gap-1 mb-3 ps-3">
                {workspaceName && (
                    <h1 className="flex-1 min-w-0 text-xl font-semibold text-gray-900 dark:text-gray-100 truncate">
                        {workspaceName}
                    </h1>
                )}
                <Link
                    to={`${base}/settings`}
                    title={t("menu.workspaceSettings")}
                    aria-label={t("menu.workspaceSettings")}
                    className="shrink-0 p-1.5 rounded-md text-muted-foreground transition-colors hover:bg-neutral-100 hover:text-gray-700 dark:hover:bg-neutral-800 dark:hover:text-gray-200"
                >
                    <Settings size={18} />
                </Link>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 lg:flex lg:flex-col lg:gap-0.5">
                <button onClick={handleCreateNote} disabled={isCreatingNote} className={itemClass()}>
                    <Edit size={16} className="shrink-0" />
                    <span className="truncate">{t("actions.newNote")}</span>
                </button>
                <button
                    type="button"
                    onClick={() => onPinnedOnlyChange(!pinnedOnly)}
                    aria-pressed={pinnedOnly}
                    className={itemClass(pinnedOnly)}
                >
                    <Pin size={16} className={pinnedOnly ? "shrink-0" : "shrink-0 text-muted-foreground"} />
                    <span className="truncate">{t("common.pinned")}</span>
                    <span className={`ml-auto shrink-0 rounded-full px-1.5 text-xs tabular-nums ${pinnedOnly ? "max-lg:bg-blue-100 max-lg:dark:bg-blue-800/60 lg:bg-white lg:dark:bg-neutral-900" : "bg-neutral-100 dark:bg-neutral-800 text-muted-foreground"}`}>
                        {pinnedCount}
                    </span>
                </button>
                {links.map(({ to, label, icon: Icon }) => (
                    <Link key={to} to={to} className={itemClass()}>
                        <Icon size={16} className="shrink-0 text-muted-foreground" />
                        <span className="truncate">{label}</span>
                    </Link>
                ))}
            </div>
        </div>
    )
}

export default WorkspaceHomeHeader
