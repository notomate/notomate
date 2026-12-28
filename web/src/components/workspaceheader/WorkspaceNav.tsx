import { Link, NavLink } from "react-router-dom"
import { useTranslation } from "react-i18next"
import { useQuery } from "@tanstack/react-query"
import { Edit, Folder, LayoutGrid, MessageSquare, Pin, Settings, Trash2, Workflow, type LucideIcon } from "lucide-react"
import { getNotes, NoteData } from "@/api/note"
import useCreateNote from "@/hooks/use-create-note"
import { cn } from "@/lib/utils"
import { useWorkspaceStore } from "@/stores/workspace"
import { navItemClass, navTitleClass, navTitleRowClass } from "./nav-item"

/** Pinned notes fetched for the count; a full page shows as "N+". */
const PINNED_COUNT_LIMIT = 100

interface WorkspaceNavProps {
    workspaceId: string
    /**
     * On the workspace home: whether the note list shows only pinned notes, and
     * how to change it. Elsewhere Pinned links to the pinned notes on the home.
     */
    pinned?: { active: boolean, onChange: (active: boolean) => void }
}

/**
 * The workspace's name with a settings icon, New note, Pinned and links to the
 * workspace's pages. On the workspace home it is tiles above the notes; from `lg`,
 * there and on the pages it links to, a list in the column beside the content.
 */
const WorkspaceNav = ({ workspaceId, pinned }: WorkspaceNavProps) => {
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
        { to: `${base}/trash`, label: t("menu.trash"), icon: Trash2 },
    ]

    const pinnedLabel = (
        <>
            <Pin size={16} className={cn("shrink-0", !pinned?.active && "text-muted-foreground")} />
            <span className="truncate">{t("common.pinned")}</span>
            <span className={cn(
                "ms-auto shrink-0 rounded-full px-1.5 text-xs tabular-nums",
                pinned?.active ? "max-lg:bg-blue-100 max-lg:dark:bg-blue-800/60 lg:bg-white lg:dark:bg-neutral-900" : "bg-neutral-100 dark:bg-neutral-800 text-muted-foreground",
            )}>
                {pinnedCount}
            </span>
        </>
    )

    return (
        <div className="px-4 pt-4 lg:pe-0 lg:pb-4">
            {/* Below lg the name and settings link live in the mobile top bar. */}
            <div className={navTitleRowClass}>
                {workspaceName && (
                    <Link to={base} className={navTitleClass}>
                        {workspaceName}
                    </Link>
                )}
                <NavLink
                    to={`${base}/settings`}
                    title={t("menu.workspaceSettings")}
                    aria-label={t("menu.workspaceSettings")}
                    className={({ isActive }) => cn(
                        "shrink-0 p-1.5 rounded-md transition-colors",
                        isActive
                            ? "bg-neutral-200/70 dark:bg-neutral-700 text-heading"
                            : "text-muted-foreground hover:bg-neutral-100 hover:text-gray-700 dark:hover:bg-neutral-800 dark:hover:text-gray-200",
                    )}
                >
                    <Settings size={18} />
                </NavLink>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 lg:flex lg:flex-col lg:gap-0.5">
                <button onClick={handleCreateNote} disabled={isCreatingNote} className={navItemClass()}>
                    <Edit size={16} className="shrink-0" />
                    <span className="truncate">{t("actions.newNote")}</span>
                </button>
                {pinned ? (
                    <button
                        type="button"
                        onClick={() => pinned.onChange(!pinned.active)}
                        aria-pressed={pinned.active}
                        className={navItemClass(pinned.active)}
                    >
                        {pinnedLabel}
                    </button>
                ) : (
                    <Link to={`${base}?pinned=1`} className={navItemClass()}>{pinnedLabel}</Link>
                )}
                {links.map(({ to, label, icon: Icon }) => (
                    <NavLink key={to} to={to} className={({ isActive }) => navItemClass(isActive)}>
                        {({ isActive }) => (
                            <>
                                <Icon size={16} className={cn("shrink-0", !isActive && "text-muted-foreground")} />
                                <span className="truncate">{label}</span>
                            </>
                        )}
                    </NavLink>
                ))}
            </div>
        </div>
    )
}

export default WorkspaceNav
