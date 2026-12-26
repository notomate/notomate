import { House, Settings2 } from "lucide-react"
import { useTranslation } from "react-i18next"
import { cn } from "@/lib/utils"
import type { HomeView } from "@/api/home"
import { SelectField } from "@/components/ui/select-field"
import { navItemClass, navTitleClass, navTitleRowClass } from "@/components/workspaceheader/nav-item"
import type { Workspace } from "@/stores/workspace"
import { homeViewIcon } from "./home-views"

// Radix selects can't hold an empty value.
const ALL = "all"

interface HomeNavProps {
    workspaces: Workspace[]
    /** A workspace id, or "" for all of them. */
    workspaceId: string
    onWorkspaceChange: (id: string) => void
    views: HomeView[]
    /** The filters of the highlighted view, "" for the overview; undefined when the page's match none. */
    active?: string
    onSelect: (filters: string) => void
    /** Undefined while there is nothing to customise yet. */
    onCustomize?: () => void
}

/**
 * The home page's counterpart of WorkspaceNav: the overview, then the user's saved
 * filters. From `lg` a list in the column beside the notes, titled with the workspace
 * they come from, which the title also changes; below it a line of tiles that scrolls
 * sideways.
 */
const HomeNav = ({ workspaces, workspaceId, onWorkspaceChange, views, active, onSelect, onCustomize }: HomeNavProps) => {
    const { t } = useTranslation()
    const items = [
        { id: "", label: t("pages.home.overview"), filters: "", icon: House },
        ...views.map((v) => ({ id: v.id, label: v.name, filters: v.filters, icon: homeViewIcon(v.filters) })),
    ]

    return (
        <div className="pt-4 lg:ps-4 lg:pb-4">
            <div className={navTitleRowClass}>
                {workspaces.length > 1 ? (
                    <SelectField
                        value={workspaceId || ALL}
                        onChange={(v) => onWorkspaceChange(v === ALL ? "" : v)}
                        options={[
                            { value: ALL, label: t("pages.home.allWorkspaces") },
                            ...workspaces.map((w) => ({ value: w.id, label: w.name })),
                        ]}
                        aria-label={t("pages.home.switchWorkspace")}
                        className={cn(navTitleClass, "-ms-3 rounded-lg border-0 bg-transparent dark:bg-transparent py-1.5 hover:bg-neutral-200/40 dark:hover:bg-neutral-800")}
                    />
                ) : <h1 className={navTitleClass}>{t("menu.home")}</h1>}
            </div>
            <div className="flex gap-2 max-lg:px-4 max-lg:overflow-x-auto hide-scrollbar lg:flex-col lg:gap-0.5">
                {items.map(({ id, label, filters, icon: Icon }) => (
                    <button key={id} type="button" aria-pressed={active === filters} onClick={() => onSelect(filters)} className={cn(navItemClass(active === filters), "max-lg:shrink-0 max-lg:grow max-lg:max-w-[12rem]")}>
                        <Icon size={16} className={cn("shrink-0", active !== filters && "text-muted-foreground")} />
                        <span className="truncate">{label}</span>
                    </button>
                ))}
                {onCustomize && <button type="button" onClick={onCustomize} title={t("pages.home.customizeViews")} className={cn(navItemClass(), "relative max-lg:shrink-0")}>
                    <Settings2 size={16} className="shrink-0 text-muted-foreground" />
                    <span className="truncate max-lg:sr-only">{t("pages.home.customize")}</span>
                </button>}
            </div>
        </div>
    )
}

export default HomeNav
