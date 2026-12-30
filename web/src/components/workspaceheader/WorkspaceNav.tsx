import { Link, NavLink } from "react-router-dom"
import { useTranslation } from "react-i18next"
import { Edit, Pin, Settings } from "lucide-react"
import useCreateNote from "@/hooks/use-create-note"
import { cn } from "@/lib/utils"
import { useWorkspaceStore } from "@/stores/workspace"
import { navItemClass, navTitleClass, navTitleRowClass } from "./nav-item"
import { usePinnedCount, workspaceLinks } from "./workspace-links"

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
 * workspace's pages. On the workspace home it is a line of tiles above the
 * notes that scrolls sideways, like HomeNav; from `lg`, there and on the pages it links
 * to, a list in the column beside the content. Below `lg` those pages have
 * WorkspaceMenuSheet instead.
 */
const WorkspaceNav = ({ workspaceId, pinned }: WorkspaceNavProps) => {
    const { t } = useTranslation()
    const { getWorkspaceById } = useWorkspaceStore()
    const workspaceName = getWorkspaceById(workspaceId)?.name
    const { handleCreateNote, isPending: isCreatingNote } = useCreateNote(workspaceId)

    const pinnedCount = usePinnedCount(workspaceId)
    const base = `/workspaces/${workspaceId}`
    const links = workspaceLinks(workspaceId, t)

    const pinnedLabel = (
        <>
            <Pin size={16} className={cn("shrink-0", !pinned?.active && "text-muted-foreground")} />
            <span className="truncate">{t("common.pinned")}</span>
            <span className={cn(
                "ms-auto shrink-0 rounded-full px-1.5 text-xs tabular-nums",
                pinned?.active ? "bg-white dark:bg-neutral-900" : "bg-neutral-100 dark:bg-neutral-800 text-muted-foreground",
            )}>
                {pinnedCount}
            </span>
        </>
    )

    return (
        <div className="pt-4 lg:ps-4 lg:pb-4">
            {/* Below lg the name is in the mobile top bar and the settings link in the menu it opens. */}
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
            <div className="flex gap-2 max-lg:px-4 max-lg:overflow-x-auto hide-scrollbar lg:flex-col lg:gap-0.5">
                <button onClick={handleCreateNote} disabled={isCreatingNote} className={cn(navItemClass(), "max-lg:shrink-0")}>
                    <Edit size={16} className="shrink-0" />
                    <span className="truncate">{t("actions.newNote")}</span>
                </button>
                {pinned ? (
                    <button
                        type="button"
                        onClick={() => pinned.onChange(!pinned.active)}
                        aria-pressed={pinned.active}
                        className={cn(navItemClass(pinned.active), "max-lg:shrink-0")}
                    >
                        {pinnedLabel}
                    </button>
                ) : (
                    <Link to={`${base}?pinned=1`} className={cn(navItemClass(), "max-lg:shrink-0")}>{pinnedLabel}</Link>
                )}
                {links.map(({ to, label, icon: Icon }) => (
                    <NavLink key={to} to={to} className={({ isActive }) => cn(navItemClass(isActive), "max-lg:shrink-0")}>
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
