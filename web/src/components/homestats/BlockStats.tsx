import { useMemo } from "react"
import { useTranslation } from "react-i18next"
import { Shapes } from "lucide-react"
import { BLOCK_KINDS } from "@/components/notefilter/note-filters"
import type { HomeStats } from "@/api/home"

const MAX_ROWS = 7

// Single series: the reference categorical slot 1, light and dark steps.
const BAR_CLASS = "bg-[#257de0] dark:bg-[#338ced]"

/**
 * Blocks per kind (images, to-dos, tables…) as one bar each, most first;
 * plain text is left out so it doesn't dwarf the rest.
 */
export const BlockKindBars = ({ blocks }: { blocks: HomeStats["blocks"] }) => {
    const { t } = useTranslation()

    const rows = useMemo(() => {
        const byType = new Map(blocks.map((b) => [b.type, b.blocks]))
        const kinds = BLOCK_KINDS
            .map((k) => ({ id: k.id, icon: k.icon, label: t(`noteFilter.block.${k.id}`), value: k.nodeTypes.reduce((n, type) => n + (byType.get(type) ?? 0), 0) }))
            .filter((k) => k.value > 0)
            .sort((a, b) => b.value - a.value)
        if (kinds.length <= MAX_ROWS) return kinds
        const rest = kinds.slice(MAX_ROWS - 1)
        return [
            ...kinds.slice(0, MAX_ROWS - 1),
            { id: "other", icon: Shapes, label: t("pages.home.otherBlocks"), value: rest.reduce((n, k) => n + k.value, 0) },
        ]
    }, [blocks, t])

    if (rows.length === 0) {
        return <p className="text-xs text-muted-foreground">{t("pages.home.noBlocks")}</p>
    }
    const max = Math.max(...rows.map((r) => r.value))

    return (
        <ul className="list-none flex flex-col gap-1.5" aria-label={t("pages.home.blocks")}>
            {rows.map(({ id, icon: Icon, label, value }) => (
                <li key={id} className="flex items-center gap-2 text-xs" title={t("pages.home.blockValue", { label, count: value })}>
                    <span className="flex items-center gap-1.5 w-20 shrink-0 text-gray-700 dark:text-gray-300">
                        <Icon size={12} className="shrink-0 text-muted-foreground" />
                        <span className="truncate">{label}</span>
                    </span>
                    <span className="flex-1 min-w-0 flex items-center gap-1.5">
                        <span className={`h-2.5 rounded-e-[4px] ${BAR_CLASS}`} style={{ width: `${(value / max) * 100}%`, minWidth: 2 }} />
                        <span className="shrink-0 tabular-nums text-muted-foreground">{value}</span>
                    </span>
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
