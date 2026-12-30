import type { ReactNode } from "react"
import { Link, useLocation, useSearchParams } from "react-router-dom"
import { useTranslation } from "react-i18next"
import { Check, Edit, House, Pin, Settings, type LucideIcon } from "lucide-react"
import { BottomSheet } from "@/components/ui/bottom-sheet"
import { menuIconClass, menuItemClass, menuListClass } from "@/components/ui/menu"
import useCreateNote from "@/hooks/use-create-note"
import { cn } from "@/lib/utils"
import { usePinnedCount, workspaceLinks } from "./workspace-links"

interface WorkspaceMenuSheetProps {
    workspaceId: string
    open: boolean
    onOpenChange: (open: boolean) => void
}

/** WorkspaceNav for phones and tablets: the same items in a bottom sheet, opened from the top bar of every workspace page. */
const WorkspaceMenuSheet = ({ workspaceId, open, onOpenChange }: WorkspaceMenuSheetProps) => {
    const { t } = useTranslation()
    const { pathname } = useLocation()
    const [searchParams] = useSearchParams()
    const { handleCreateNote, isPending: isCreatingNote } = useCreateNote(workspaceId)
    const pinnedCount = usePinnedCount(workspaceId, open)

    const base = `/workspaces/${workspaceId}`
    const isHome = pathname === base || pathname === `${base}/`
    const isPinned = isHome && searchParams.has("pinned")
    const close = () => onOpenChange(false)

    const item = (to: string, label: string, Icon: LucideIcon, active: boolean, extra?: ReactNode) => (
        <Link
            key={to}
            to={to}
            onClick={close}
            aria-current={active ? "page" : undefined}
            className={cn(menuItemClass(true), active && "bg-neutral-100 dark:bg-neutral-800 font-medium")}
        >
            <span className={menuIconClass()}><Icon size={18} /></span>
            <span className="flex-1 min-w-0 truncate">{label}</span>
            {extra}
            {active && <Check size={16} className="shrink-0" />}
        </Link>
    )
    const divider = <div className="my-1.5 border-t border-neutral-200 dark:border-neutral-700" />

    return (
        <BottomSheet open={open} onOpenChange={onOpenChange}>
            <nav className={menuListClass} aria-label={t("menu.workspace")}>
                <button type="button" onClick={() => { close(); handleCreateNote() }} disabled={isCreatingNote} className={menuItemClass(true)}>
                    <span className={menuIconClass()}><Edit size={18} /></span>
                    <span className="flex-1 min-w-0 truncate">{t("actions.newNote")}</span>
                </button>
                {divider}
                {item(base, t("menu.notes"), House, isHome && !isPinned)}
                {item(`${base}?pinned=1`, t("common.pinned"), Pin, isPinned, (
                    <span className="shrink-0 text-sm tabular-nums text-muted-foreground">{pinnedCount}</span>
                ))}
                {workspaceLinks(workspaceId, t).map(({ to, label, icon }) =>
                    item(to, label, icon, pathname === to || pathname.startsWith(`${to}/`)))}
                {divider}
                {item(`${base}/settings`, t("menu.workspaceSettings"), Settings, pathname === `${base}/settings`)}
            </nav>
        </BottomSheet>
    )
}

export default WorkspaceMenuSheet
