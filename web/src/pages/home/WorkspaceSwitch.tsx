import { useState } from "react"
import { Check, Layers } from "lucide-react"
import { useTranslation } from "react-i18next"
import { cn } from "@/lib/utils"
import useMediaQuery from "@/hooks/use-media-query"
import { BottomSheet } from "@/components/ui/bottom-sheet"
import { menuIconClass, menuItemClass, menuListClass } from "@/components/ui/menu"
import { SelectField } from "@/components/ui/select-field"
import type { Workspace } from "@/stores/workspace"

// Radix selects can't hold an empty value.
const ALL = "all"

const Initial = ({ name }: { name: string }) => (
    <span className="shrink-0 grid place-items-center size-5 rounded bg-neutral-200 dark:bg-neutral-700 text-[11px] font-semibold uppercase text-gray-700 dark:text-gray-200">
        {name.slice(0, 1)}
    </span>
)

/**
 * Narrows the home page to one workspace or shows all of them: a select from
 * `xl`, where the search row has room for it; below it, a button that opens a bottom sheet, like the view switch.
 */
const WorkspaceSwitch = ({ workspaces, value, onChange, floating }: {
    workspaces: Workspace[]
    /** A workspace id, or "" for all of them. */
    value: string
    onChange: (id: string) => void
    /** Floating over a map: adds a shadow. */
    floating?: boolean
}) => {
    const { t } = useTranslation()
    const isXl = useMediaQuery("(min-width: 1280px)")
    const [sheetOpen, setSheetOpen] = useState(false)

    if (isXl) {
        return (
            <SelectField
                value={value || ALL}
                onChange={(v) => onChange(v === ALL ? "" : v)}
                options={[
                    { value: ALL, label: t("pages.home.allWorkspaces") },
                    ...workspaces.map((w) => ({ value: w.id, label: w.name })),
                ]}
                aria-label={t("pages.home.switchWorkspace")}
                className={cn("w-36 shrink-0 h-[42px] rounded-lg border-neutral-200 text-sm text-gray-900 dark:text-gray-100", floating && "shadow-md")}
            />
        )
    }

    const pick = (id: string) => {
        onChange(id)
        setSheetOpen(false)
    }
    return (
        <>
            <button
                type="button"
                onClick={() => setSheetOpen(true)}
                aria-label={t("pages.home.switchWorkspace")}
                aria-haspopup="dialog"
                aria-pressed={sheetOpen}
                title={t("pages.home.switchWorkspace")}
                className={cn(
                    "shrink-0 p-3 rounded-lg border transition-colors",
                    floating && "shadow-md",
                    value
                        ? "border-blue-300 dark:border-blue-700 bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300"
                        : "border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-muted-foreground hover:bg-neutral-100 dark:hover:bg-neutral-800",
                )}
            >
                <Layers size={16} />
            </button>
            <BottomSheet open={sheetOpen} onOpenChange={setSheetOpen}>
                <div className={menuListClass} role="group" aria-label={t("pages.home.switchWorkspace")}>
                    <button type="button" aria-pressed={!value} onClick={() => pick("")} className={menuItemClass(true)}>
                        <span className={menuIconClass()}><Layers size={16} /></span>
                        <span className="flex-1">{t("pages.home.allWorkspaces")}</span>
                        {!value && <Check size={16} className="shrink-0" />}
                    </button>
                    {workspaces.map((w) => (
                        <button key={w.id} type="button" aria-pressed={value === w.id} onClick={() => pick(w.id)} className={menuItemClass(true)}>
                            <span className={menuIconClass()}><Initial name={w.name} /></span>
                            <span className="flex-1 min-w-0 truncate">{w.name}</span>
                            {value === w.id && <Check size={16} className="shrink-0" />}
                        </button>
                    ))}
                </div>
            </BottomSheet>
        </>
    )
}

export default WorkspaceSwitch
