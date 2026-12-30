import { useState } from "react"
import { useTranslation } from "react-i18next"
import { ChevronDown } from "lucide-react"
import useCurrentWorkspaceId from "@/hooks/use-currentworkspace-id"
import { useWorkspaceStore } from "@/stores/workspace"
import MobileTopBar from "@/components/mobiletopbar/MobileTopBar"
import { useAppLayout } from "@/components/applayout/AppLayout"
import WorkspaceMenuSheet from "./WorkspaceMenuSheet"

/**
 * Mobile top bar for workspace pages, titled with the workspace name, which
 * opens the menu of its pages and settings.
 */
const WorkspaceHeader = () => {
    const workspaceId = useCurrentWorkspaceId()
    const { onOpenSidebar } = useAppLayout()
    const { t } = useTranslation()
    const { getWorkspaceById } = useWorkspaceStore()
    const [menuOpen, setMenuOpen] = useState(false)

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
        />
        <WorkspaceMenuSheet workspaceId={workspaceId} open={menuOpen} onOpenChange={setMenuOpen} />
        </>
    )
}

export default WorkspaceHeader
