import { useState } from "react"
import { Link, useMatch } from "react-router-dom"
import { useTranslation } from "react-i18next"
import { ChevronDown, Settings } from "lucide-react"
import useCurrentWorkspaceId from "@/hooks/use-currentworkspace-id"
import { useWorkspaceStore } from "@/stores/workspace"
import MobileTopBar from "@/components/mobiletopbar/MobileTopBar"
import { useAppLayout } from "@/components/applayout/AppLayout"
import WorkspaceMenuSheet from "./WorkspaceMenuSheet"

/**
 * Mobile top bar for workspace pages, titled with the workspace name, which
 * opens the menu of its pages. On the workspace home it also links to the
 * workspace settings.
 */
const WorkspaceHeader = () => {
    const workspaceId = useCurrentWorkspaceId()
    const { onOpenSidebar } = useAppLayout()
    const { t } = useTranslation()
    const { getWorkspaceById } = useWorkspaceStore()
    const [menuOpen, setMenuOpen] = useState(false)
    const isHome = !!useMatch("/workspaces/:workspaceId")

    return (
        <>
        <MobileTopBar
            title={
                <button
                    type="button"
                    onClick={() => setMenuOpen(true)}
                    aria-haspopup="dialog"
                    aria-expanded={menuOpen}
                    className="max-w-full flex items-center gap-1 px-2 py-1.5 rounded-md hover:bg-neutral-100 dark:hover:bg-neutral-800"
                >
                    <span className="truncate">{getWorkspaceById(workspaceId)?.name ?? t("menu.workspace")}</span>
                    <ChevronDown size={16} className="shrink-0 text-muted-foreground" />
                </button>
            }
            onOpenSidebar={onOpenSidebar}
            rightActions={isHome ? (
                <Link
                    to={`/workspaces/${workspaceId}/settings`}
                    title={t("menu.workspaceSettings")}
                    aria-label={t("menu.workspaceSettings")}
                    className="p-2 -mr-2 rounded-md text-muted-foreground hover:bg-neutral-100 dark:hover:bg-neutral-800"
                >
                    <Settings size={16} />
                </Link>
            ) : undefined}
        />
        <WorkspaceMenuSheet workspaceId={workspaceId} open={menuOpen} onOpenChange={setMenuOpen} />
        </>
    )
}

export default WorkspaceHeader
