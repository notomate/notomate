import { useEffect, useRef } from "react"
import { Layers } from "lucide-react"
import { useTranslation } from "react-i18next"
import { cn } from "@/lib/utils"
import { navItemClass, navTitleClass, navTitleRowClass } from "@/components/workspaceheader/nav-item"
import type { Workspace } from "@/stores/workspace"

/**
 * The home page's counterpart of WorkspaceNav: which workspace's notes to show.
 * From `lg` a list in the column beside the notes; below it a line of tiles above
 * them that scrolls sideways, hidden when there is only one workspace.
 */
const HomeNav = ({ workspaces, value, onChange }: {
    workspaces: Workspace[]
    /** A workspace id, or "" for all of them. */
    value: string
    onChange: (id: string) => void
}) => {
    const { t } = useTranslation()
    const rowRef = useRef<HTMLDivElement>(null)

    // Keep the picked tile in view, e.g. when the page opens with one far along the line.
    // Only sideways: scrollIntoView would also scroll the page.
    useEffect(() => {
        const row = rowRef.current
        const tile = row?.querySelector('[aria-pressed="true"]')
        if (!row || !tile) return
        const r = row.getBoundingClientRect()
        const b = tile.getBoundingClientRect()
        row.scrollBy({ left: b.left + b.width / 2 - (r.left + r.width / 2) })
    }, [value, workspaces.length])

    const itemClass = (active: boolean) => cn(navItemClass(active), "max-lg:shrink-0 max-lg:grow max-lg:max-w-[12rem]")

    return (
        <div className={cn("pt-4 lg:ps-4 lg:pb-4", workspaces.length < 2 && "max-lg:hidden")}>
            <div className={navTitleRowClass}>
                <h1 className={navTitleClass}>{t("menu.home")}</h1>
            </div>
            <div
                ref={rowRef}
                role="group"
                aria-label={t("pages.home.switchWorkspace")}
                className="flex gap-2 max-lg:px-4 max-lg:overflow-x-auto hide-scrollbar lg:flex-col lg:gap-0.5"
            >
                <button type="button" aria-pressed={!value} onClick={() => onChange("")} className={itemClass(!value)}>
                    <Layers size={16} className={cn("shrink-0", value && "text-muted-foreground")} />
                    <span className="truncate">{t("pages.home.allWorkspaces")}</span>
                </button>
                {workspaces.map((w) => (
                    <button key={w.id} type="button" aria-pressed={value === w.id} onClick={() => onChange(w.id)} className={itemClass(value === w.id)}>
                        {/* Takes the icon's space, so the names line up. */}
                        <span className="shrink-0 grid place-items-center size-5 -m-0.5 rounded bg-neutral-200 dark:bg-neutral-700 text-[11px] font-semibold uppercase">
                            {w.name.slice(0, 1)}
                        </span>
                        <span className="truncate">{w.name}</span>
                    </button>
                ))}
            </div>
        </div>
    )
}

export default HomeNav
