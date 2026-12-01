import { useEffect, useRef, useState } from "react"
import { useTranslation } from "react-i18next"
import { useQuery } from "@tanstack/react-query"
import { FileText, Loader2, Search, X } from "lucide-react"
import { getViews } from "@/api/view"
import type { View } from "@/types/view"
import { VIEW_TYPE_INFO } from "@/components/views/view-types"

/** Views loaded for picking; enough for a workspace, the search narrows them. */
const PICK_LIMIT = 200

interface ViewPickerProps {
    workspaceId: string
    onSelect: (view: View) => void
    onCancel: () => void
}

/** Inline list of the workspace's views, shown by an "Existing view" block until one is picked. */
const ViewPicker = ({ workspaceId, onSelect, onCancel }: ViewPickerProps) => {
    const { t } = useTranslation()
    const [query, setQuery] = useState("")
    const inputRef = useRef<HTMLInputElement>(null)

    useEffect(() => { inputRef.current?.focus() }, [])

    const { data: views = [], isLoading } = useQuery({
        queryKey: ["views", workspaceId, "picker"],
        queryFn: () => getViews(workspaceId, 1, PICK_LIMIT),
        enabled: !!workspaceId,
    })

    const needle = query.trim().toLowerCase()
    const matches = views.filter((v) => !needle || v.name.toLowerCase().includes(needle))

    return (
        <div className="border dark:border-neutral-700 rounded-lg overflow-hidden bg-white dark:bg-neutral-900">
            <div className="flex items-center gap-2 px-3 py-2 border-b dark:border-neutral-700 bg-gray-50 dark:bg-neutral-800/50">
                <Search size={14} className="shrink-0 text-muted-foreground" />
                <input
                    ref={inputRef}
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    onKeyDown={(e) => {
                        // Keep keys inside the picker away from the editor's own shortcuts.
                        e.stopPropagation()
                        if (e.key === "Escape") onCancel()
                        if (e.key === "Enter" && matches.length === 1) onSelect(matches[0])
                    }}
                    placeholder={t("views.pickExisting")}
                    className="flex-1 min-w-0 bg-transparent text-sm outline-none"
                />
                <button
                    type="button"
                    onClick={onCancel}
                    title={t("actions.cancel")}
                    aria-label={t("actions.cancel")}
                    className="shrink-0 p-1 rounded text-muted-foreground hover:bg-gray-100 dark:hover:bg-neutral-800"
                >
                    <X size={14} />
                </button>
            </div>
            <div className="max-h-64 overflow-y-auto py-1">
                {isLoading ? (
                    <div className="px-3 py-2"><Loader2 size={16} className="animate-spin text-muted-foreground" /></div>
                ) : matches.length === 0 ? (
                    <div className="px-3 py-2 text-sm text-muted-foreground">
                        {needle ? t("views.noMatch") : t("views.empty")}
                    </div>
                ) : (
                    matches.map((view) => {
                        const info = VIEW_TYPE_INFO[view.type]
                        const Icon = info?.icon ?? FileText
                        return (
                            <button
                                key={view.id}
                                type="button"
                                onClick={() => onSelect(view)}
                                className="w-full flex items-center gap-2 px-3 py-1.5 text-left text-sm hover:bg-gray-100 dark:hover:bg-neutral-800"
                            >
                                <Icon size={14} className="shrink-0 text-blue-500 dark:text-blue-400" />
                                <span className="flex-1 min-w-0 truncate text-gray-700 dark:text-gray-200">
                                    {view.name || (info ? t(info.labelKey) : view.type)}
                                </span>
                                {info && <span className="shrink-0 text-xs text-muted-foreground">{t(info.labelKey)}</span>}
                            </button>
                        )
                    })
                )}
            </div>
        </div>
    )
}

export default ViewPicker
