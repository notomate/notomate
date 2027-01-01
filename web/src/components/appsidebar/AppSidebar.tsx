import { ReactNode, useEffect, useState } from "react"
import { PanelLeftClose, PanelLeftOpen, PanelRight, Compass, House, Feather, Plus } from "lucide-react"
import { useTranslation } from "react-i18next"
import { Link, useLocation, useNavigate } from "react-router-dom"
import UserMenu from "@/components/usermenu/UserMenu"
import { cn } from "@/lib/utils"
import { SCROLL_FADE, useScrollFade } from "@/hooks/use-scroll-fade"
import PreferenceControls from "./PreferenceControls"
import { useCurrentUserStore } from "@/stores/current-user"
import { useWorkspaceStore } from "@/stores/workspace"
import { createWorkspace } from "@/api/workspace"
import logo from "@/assets/app.svg"

const navItemBase = "w-full flex items-center gap-2 px-3 py-2.5 lg:px-3 lg:py-2 rounded-md text-sm cursor-pointer select-none transition-colors duration-100 hover:bg-neutral-100 dark:hover:bg-neutral-800"
const navItemClass = `${navItemBase} text-muted-foreground hover:text-gray-700 dark:hover:text-gray-300`
const navItemActiveClass = `${navItemBase} text-gray-900 dark:text-gray-100 font-semibold`
const groupLabelClass = "px-1 pt-4 pb-2 text-xs font-medium text-muted-foreground select-none"

const navIconClass = (collapsed: boolean) => cn("shrink-0 size-4", !collapsed && "lg:size-3.5")

// Collapsed, an item is only its icon. The label stays for screen readers, and
// the item is its containing block so that it can't add to the scroll area.
const navItemCollapsedClass = "relative lg:justify-center lg:px-0"

interface NavItemProps {
    to: string
    icon: ReactNode
    label: string
    active?: boolean
    collapsed: boolean
    onClick: () => void
}

const NavItem = ({ to, icon, label, active = false, collapsed, onClick }: NavItemProps) => (
    <Link
        to={to}
        onClick={onClick}
        title={collapsed ? label : undefined}
        aria-current={active ? "page" : undefined}
        className={cn(
            active ? navItemActiveClass : navItemClass,
            collapsed && navItemCollapsedClass,
            collapsed && active && "lg:bg-neutral-200/70 lg:dark:bg-neutral-700",
        )}
    >
        {icon}
        <span className={cn("leading-snug truncate", collapsed && "lg:sr-only")}>{label}</span>
    </Link>
)

interface WorkspaceListProps {
    workspaceId?: string
    collapsed: boolean
    onExpand: () => void
    onClose: () => void
}

/** Every workspace the user belongs to, plus an inline field to create one. */
const WorkspaceList = ({ workspaceId, collapsed, onExpand, onClose }: WorkspaceListProps) => {
    const { t } = useTranslation()
    const navigate = useNavigate()
    const { workspaces, fetchWorkspaces } = useWorkspaceStore()
    const [isCreating, setIsCreating] = useState(false)
    const [name, setName] = useState("")

    const stopCreating = () => {
        setIsCreating(false)
        setName("")
    }

    const startCreating = () => {
        // The name field needs the full width, which the drawer already has.
        if (collapsed && window.matchMedia("(min-width: 1024px)").matches) onExpand()
        setIsCreating(true)
    }

    const handleCreate = async () => {
        const trimmed = name.trim()
        if (!trimmed) return stopCreating()
        try {
            const workspace = await createWorkspace({ name: trimmed })
            await fetchWorkspaces()
            stopCreating()
            if (workspace.id) navigate(`/workspaces/${workspace.id}`)
        } catch (error) {
            console.error("Failed to create workspace:", error)
        }
    }

    return (
        <div>
            <div className={cn(groupLabelClass, collapsed && "lg:hidden")}>{t("menu.workspaces")}</div>
            {collapsed && <div aria-hidden className="hidden lg:block my-2 border-t border-neutral-200 dark:border-neutral-700" />}
            {workspaces.map(w => (
                <NavItem
                    key={w.id}
                    to={`/workspaces/${w.id}`}
                    label={w.name}
                    icon={
                        <span aria-hidden className={cn("shrink-0 grid place-items-center size-5 rounded bg-neutral-200 dark:bg-neutral-700 text-[11px] font-semibold uppercase", collapsed && "lg:dark:bg-neutral-600")}>
                            {w.name.slice(0, 1)}
                        </span>
                    }
                    active={w.id === workspaceId}
                    collapsed={collapsed}
                    onClick={onClose}
                />
            ))}
            {isCreating && (
                <form
                    className={cn("px-1 py-1", collapsed && "lg:hidden")}
                    onSubmit={(e) => { e.preventDefault(); handleCreate() }}
                >
                    <input
                        autoFocus
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        onBlur={() => { if (!name.trim()) stopCreating() }}
                        onKeyDown={(e) => { if (e.key === "Escape") stopCreating() }}
                        placeholder={t("pages.workspaceSetup.workspaceName")}
                        className="w-full px-2 py-1.5 rounded-md text-sm border dark:border-neutral-600 bg-white dark:bg-neutral-700 dark:text-neutral-100"
                    />
                </form>
            )}
            {(!isCreating || collapsed) && (
                <button
                    onClick={startCreating}
                    title={collapsed ? t("menu.newWorkspace") : undefined}
                    className={cn(navItemClass, collapsed && navItemCollapsedClass, isCreating && "max-lg:hidden")}
                >
                    <Plus className={navIconClass(collapsed)} />
                    <span className={cn("leading-snug", collapsed && "lg:sr-only")}>{t("menu.newWorkspace")}</span>
                </button>
            )}
        </div>
    )
}

const COLLAPSED_KEY = "appSidebarCollapsed"

/** Collapsed unless this browser chose to keep the sidebar open. */
const readCollapsed = () => {
    try {
        return localStorage.getItem(COLLAPSED_KEY) !== "false"
    } catch {
        return true
    }
}

const saveCollapsed = (collapsed: boolean) => {
    try {
        localStorage.setItem(COLLAPSED_KEY, String(collapsed))
    } catch {
        // Storage full or blocked: the choice just isn't remembered
    }
}

interface AppSidebarProps {
    /** The workspace of the current page; undefined on top-level pages. */
    workspaceId?: string
    isOpen: boolean
    onClose: () => void
}

/**
 * The app sidebar: top-level pages and the list of workspaces. A workspace's
 * own pages (notes, files, workflows…) are reached from the tab bar inside it.
 * On large screens it can be collapsed to a strip of icons;
 * below that it is a drawer, which always shows everything.
 */
const AppSidebar = ({ workspaceId, isOpen, onClose }: AppSidebarProps) => {
    const { t } = useTranslation()
    const { pathname } = useLocation()
    const { user } = useCurrentUserStore()
    const [isCollapsed, setIsCollapsed] = useState(readCollapsed)
    const workspaceCount = useWorkspaceStore((s) => s.workspaces.length)
    const { ref: navRef, style: navFade } = useScrollFade<HTMLElement>()
    const ToggleIcon = isCollapsed ? PanelLeftOpen : PanelLeftClose
    const toggleLabel = t(isCollapsed ? "views.showSidebar" : "views.hideSidebar")

    // Bring the current workspace into view, clear of the faded edges. Not with
    // scrollIntoView, which could also scroll the page to the closed drawer.
    useEffect(() => {
        const nav = navRef.current
        const current = workspaceId && nav?.querySelector("[aria-current=page]")
        if (!nav || !current) return
        const view = nav.getBoundingClientRect()
        const item = current.getBoundingClientRect()
        const above = view.top + SCROLL_FADE - item.top
        const below = item.bottom - (view.bottom - SCROLL_FADE)
        if (above > 0) nav.scrollTop -= above
        else if (below > 0) nav.scrollTop += below
    }, [navRef, workspaceId, workspaceCount, isCollapsed])

    const changeCollapsed = (collapsed: boolean) => {
        setIsCollapsed(collapsed)
        saveCollapsed(collapsed)
    }

    return (
        <>
        {/* Mobile: dim the page behind the slide-out sidebar; tap to close. */}
        <div
            aria-hidden
            onClick={onClose}
            className={`lg:hidden fixed inset-0 z-drawer-backdrop bg-black/40 transition-opacity duration-200 ${isOpen ? "opacity-100" : "opacity-0 pointer-events-none"}`}
        />
        <div
            className={`fixed inset-y-0 left-0 z-drawer w-[280px] max-w-[85vw] shadow-xl transition-transform duration-200 ease-out ${isOpen ? "translate-x-0" : "-translate-x-full"} lg:static lg:z-auto ${isCollapsed ? "lg:w-12" : "lg:w-[240px]"} lg:max-w-none lg:shadow-none lg:translate-x-0 lg:transition-none h-full flex flex-col shrink-0 bg-neutral-50 dark:bg-neutral-800 border-r border-neutral-200 dark:border-neutral-700`}
        >
            <div className={cn("px-3 pt-3 pb-1 flex items-center gap-2", isCollapsed && "lg:px-0 lg:justify-center")}>
                <div className={cn("flex-1 min-w-0 flex items-center gap-2 px-2 py-1.5 select-none", isCollapsed && "lg:hidden")}>
                    <img src={logo} className="w-6 shrink-0 dark:invert" alt="logo" />
                    <span className="text-sm font-semibold text-gray-900 dark:text-gray-100 truncate">Notomate</span>
                </div>
                <button
                    aria-label="close sidebar"
                    className="lg:hidden shrink-0 p-2 rounded-md hover:bg-neutral-100 dark:hover:bg-neutral-800 text-muted-foreground"
                    onClick={onClose}
                >
                    <PanelRight size={16} />
                </button>
                <button
                    type="button"
                    aria-label={toggleLabel}
                    title={toggleLabel}
                    aria-expanded={!isCollapsed}
                    className="hidden lg:block shrink-0 p-2 rounded-md hover:bg-neutral-100 dark:hover:bg-neutral-700 text-muted-foreground"
                    onClick={() => changeCollapsed(!isCollapsed)}
                >
                    <ToggleIcon size={16} />
                </button>
            </div>

            <nav ref={navRef} style={navFade} className={cn("px-3 py-1 flex-1 overflow-auto", isCollapsed && "lg:px-2 lg:[scrollbar-width:none]")}>
                <div>
                    {user && (
                        <NavItem
                            to="/home"
                            label={t("menu.home")}
                            icon={<House className={navIconClass(isCollapsed)} />}
                            active={pathname.startsWith("/home")}
                            collapsed={isCollapsed}
                            onClick={onClose}
                        />
                    )}
                    {user && (
                        <NavItem
                            to={`/users/${user.id}`}
                            label={t("menu.myNotes")}
                            icon={<Feather className={navIconClass(isCollapsed)} />}
                            active={pathname === `/users/${user.id}`}
                            collapsed={isCollapsed}
                            onClick={onClose}
                        />
                    )}
                    <NavItem
                        to="/explore"
                        label={t("menu.explore")}
                        icon={<Compass className={navIconClass(isCollapsed)} />}
                        active={pathname.startsWith("/explore")}
                        collapsed={isCollapsed}
                        onClick={onClose}
                    />
                    {user && (
                        <WorkspaceList
                            workspaceId={workspaceId}
                            collapsed={isCollapsed}
                            onExpand={() => changeCollapsed(false)}
                            onClose={onClose}
                        />
                    )}
                </div>
            </nav>

            <div className="shrink-0 px-2 pb-1">
                <PreferenceControls collapsed={isCollapsed} />
            </div>

            <div className="shrink-0 p-2 border-t border-neutral-200 dark:border-neutral-700">
                <UserMenu collapsed={isCollapsed} onNavigate={onClose} />
            </div>
        </div>
        </>
    )
}

export default AppSidebar
