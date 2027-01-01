import { useMemo } from "react"
import { useTranslation } from "react-i18next"
import { cn } from "@/lib/utils"
import { BLOCK_KINDS } from "@/components/notefilter/note-filters"
import type { HomeStats } from "@/api/home"

// Single series: the reference categorical slot 1, light and dark steps.
const BAR_CLASS = "bg-[#257de0] dark:bg-[#338ced]"

/** Whether BlockKindBars has a bar to show. */
export const hasBlockKinds = (blocks: HomeStats["blocks"]) =>
    BLOCK_KINDS.some((k) => blocks.some((b) => b.blocks > 0 && k.nodeTypes.includes(b.type)))

/**
 * Blocks per kind (images, to-dos, tables…) as one bar each, most first;
 * plain text is left out so it doesn't dwarf the rest. Picking a kind
 * filters the notes by it.
 */
export const BlockKindBars = ({ blocks, selected, onToggle }: {
    blocks: HomeStats["blocks"]
    /** BLOCK_KINDS ids */
    selected: string[]
    onToggle: (kind: string) => void
}) => {
    const { t } = useTranslation()

    const rows = useMemo(() => {
        const byType = new Map(blocks.map((b) => [b.type, b.blocks]))
        return BLOCK_KINDS
            .map((k) => ({ id: k.id, icon: k.icon, label: t(`noteFilter.block.${k.id}`), value: k.nodeTypes.reduce((n, type) => n + (byType.get(type) ?? 0), 0) }))
            .filter((k) => k.value > 0)
            .sort((a, b) => b.value - a.value)
    }, [blocks, t])

    if (rows.length === 0) {
        return <p className="text-xs text-muted-foreground">{t("pages.home.noBlocks")}</p>
    }
    const max = Math.max(...rows.map((r) => r.value))

    return (
        <ul className="list-none flex flex-col" aria-label={t("pages.home.blocks")}>
            {rows.map(({ id, icon: Icon, label, value }) => (
                <li key={id}>
                    <button
                        type="button"
                        aria-pressed={selected.includes(id)}
                        aria-label={t("pages.home.blockValue", { label, count: value })}
                        title={t("pages.home.blockValue", { label, count: value })}
                        onClick={() => onToggle(id)}
                        className={cn(
                            "-mx-1.5 w-[calc(100%+0.75rem)] px-1.5 py-[3px] rounded-md flex items-center gap-2 text-xs text-start transition-colors",
                            selected.includes(id) ? "bg-blue-100 dark:bg-blue-900/40" : "hover:bg-neutral-100 dark:hover:bg-neutral-800",
                        )}
                    >
                        <span className="flex items-center gap-1.5 w-20 shrink-0 text-gray-700 dark:text-gray-300">
                            <Icon size={12} className="shrink-0 text-muted-foreground" />
                            <span className="truncate">{label}</span>
                        </span>
                        <span className="flex-1 min-w-0 flex items-center gap-1.5">
                            <span className={`h-2.5 rounded-e-[4px] ${BAR_CLASS}`} style={{ width: `${(value / max) * 100}%`, minWidth: 2 }} />
                            <span className="shrink-0 tabular-nums text-muted-foreground">{value}</span>
                        </span>
                    </button>
                </li>
            ))}
        </ul>
    )
}

/** Done out of all to-do items, as a meter and a number. */
export const TaskMeter = ({ tasks }: { tasks: HomeStats["tasks"] }) => {
    const { t } = useTranslation()
    const total = tasks.open + tasks.done
    if (total === 0) {
        return <p className="text-xs text-muted-foreground">{t("pages.home.noTasks")}</p>
    }
    const pct = Math.round((tasks.done / total) * 100)
    return (
        <div className="flex flex-col gap-1.5">
            <div className="flex items-baseline justify-between text-xs">
                <span className="text-gray-700 dark:text-gray-300">{t("pages.home.tasksDone", { done: tasks.done, total })}</span>
                <span className="tabular-nums font-medium text-gray-900 dark:text-gray-100">{pct}%</span>
            </div>
            <div
                className="h-2.5 rounded-[4px] bg-neutral-100 dark:bg-neutral-800 overflow-hidden"
                role="meter"
                aria-valuemin={0}
                aria-valuemax={total}
                aria-valuenow={tasks.done}
                aria-label={t("pages.home.tasks")}
            >
                <div className={`h-full rounded-e-[4px] ${BAR_CLASS}`} style={{ width: `${pct}%` }} />
            </div>
        </div>
    )
}
