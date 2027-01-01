import { ReactNode } from "react"
import type { UseQueryResult } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { Activity, BarChart3, Hash, ListTodo, type LucideIcon } from "lucide-react"
import type { HomeStats } from "@/api/home"
import type { TagCount } from "@/api/search"
import { cn } from "@/lib/utils"
import LoadError from "@/components/loaderror/LoadError"
import type { NoteFilters } from "@/components/notefilter/note-filters"
import ActivityHeatmap from "./ActivityHeatmap"
import { BlockKindBars, TaskMeter, hasBlockKinds } from "./BlockStats"

const Section = ({ icon: Icon, title, className, headerClassName, children }: { icon: LucideIcon, title: string, className?: string, headerClassName?: string, children: ReactNode }) => (
    <section className={cn("flex flex-col gap-2 min-w-0", className)}>
        <div className={cn("px-4 flex items-center gap-2 text-gray-700 dark:text-gray-200", headerClassName)}>
            <Icon size={16} className="shrink-0 text-muted-foreground" />
            <h2 className="text-sm font-semibold leading-normal truncate">{title}</h2>
        </div>
        {children}
    </section>
)

const Card = ({ children }: { children: ReactNode }) => (
    <div className="mx-4 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 p-3">
        {children}
    </div>
)

const Empty = ({ children }: { children: ReactNode }) => (
    <p className="px-4 py-6 text-center text-sm text-muted-foreground">{children}</p>
)

const sameTag = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()

/** The most used tags, as shortcuts that filter the notes. */
const TagShortcuts = ({ tags, selected, onToggle }: { tags: TagCount[], selected: string[], onToggle: (tag: string) => void }) => (
    <div className="px-4 flex flex-wrap gap-1.5">
        {tags.map(({ tag, count }) => {
            const active = selected.some((s) => sameTag(s, tag))
            return (
                <button
                    key={tag}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onToggle(tag)}
                    className={cn(
                        "inline-flex items-center gap-1 max-w-full px-2 py-1 rounded-full text-xs transition-colors",
                        active
                            ? "bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300"
                            : "bg-neutral-200/60 text-gray-700 hover:bg-neutral-200 dark:bg-neutral-800 dark:text-gray-300 dark:hover:bg-neutral-700",
                    )}
                >
                    <span className="truncate">#{tag}</span>
                    <span className="shrink-0 tabular-nums opacity-60">{count}</span>
                </button>
            )
        })}
    </div>
)

interface NoteStatsProps {
    stats: UseQueryResult<HomeStats>
    tags: string[]
    onToggleTag: (tag: string) => void
    filters: NoteFilters
    onFiltersChange: (patch: Partial<NoteFilters>) => void
    /** Leaves out the sections with nothing to show. */
    hideEmpty?: boolean
}

/** The day picked in the heatmap, a custom range of one day of creation, and how to pick one. */
export const heatmapDay = ({ datePreset, dateField, customFrom, customTo }: NoteFilters, onChange: (patch: Partial<NoteFilters>) => void) => ({
    selectedDay: (datePreset === "custom" && dateField === "created" && customFrom === customTo && customFrom) || null,
    onSelectDay: (d: string | null) =>
        onChange({ dateField: "created", datePreset: d ? "custom" : "any", customFrom: d ?? "", customTo: d ?? "" }),
})

/**
 * Activity, tags, block counts and to-dos of the notes on the page, each a
 * shortcut to a filter. For the column beside the notes.
 */
const NoteStats = ({ stats, tags, onToggleTag, filters, onFiltersChange, hideEmpty = false }: NoteStatsProps) => {
    const { t } = useTranslation()
    const { blockKinds } = filters
    const toggleBlockKind = (kind: string) =>
        onFiltersChange({ blockKinds: blockKinds.includes(kind) ? blockKinds.filter((k) => k !== kind) : [...blockKinds, kind] })

    const shown = (filled: boolean) => !hideEmpty || filled

    return (
        <div className="flex flex-col gap-5">
            {/* The heading is as tall as the search box, so the first card lines up with the first note. */}
            <Section icon={Activity} title={t("pages.home.activity")} headerClassName="h-[42px]">
                <Card>
                    {stats.data ? <ActivityHeatmap activity={stats.data.activity} {...heatmapDay(filters, onFiltersChange)} />
                        : stats.isError ? <LoadError onRetry={() => stats.refetch()} />
                        : <div className="h-[178px] animate-pulse rounded bg-neutral-100 dark:bg-neutral-800" />}
                </Card>
            </Section>
            {stats.data && (
                <>
                    {shown(stats.data.tags.length > 0) && <Section icon={Hash} title={t("pages.home.tags")}>
                        {stats.data.tags.length === 0 ? <Empty>{t("pages.home.noTags")}</Empty>
                            : <TagShortcuts tags={stats.data.tags} selected={tags} onToggle={onToggleTag} />}
                    </Section>}
                    {shown(hasBlockKinds(stats.data.blocks)) && <Section icon={BarChart3} title={t("pages.home.blocks")}>
                        <Card><BlockKindBars blocks={stats.data.blocks} selected={blockKinds} onToggle={toggleBlockKind} /></Card>
                    </Section>}
                    {shown(stats.data.tasks.open + stats.data.tasks.done > 0) && <Section icon={ListTodo} title={t("pages.home.tasks")}>
                        <Card><TaskMeter tasks={stats.data.tasks} /></Card>
                    </Section>}
                </>
            )}
        </div>
    )
}

export default NoteStats
