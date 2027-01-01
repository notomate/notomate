import { useCallback, useMemo, useState } from "react"
import { useTranslation } from "react-i18next"
import { cn } from "@/lib/utils"

// Few enough that cells stay about 13px wide in the home sidebar card.
export const HEATMAP_WEEKS = 15

// One hue, light to dark: the reference sequential blue ramp (steps 150,
// 300, 500, 650). Dark mode gets its own steps, brightest for the most.
const LEVEL_CLASS = [
    "bg-neutral-100 dark:bg-neutral-800",
    "bg-[#b6d5f8] dark:bg-[#0f4a96]",
    "bg-[#6aabf1] dark:bg-[#1b64be]",
    "bg-[#2370cd] dark:bg-[#338ced]",
    "bg-[#0f4a96] dark:bg-[#84b9f3]",
]

// Cells grow with the card, up to MAX_CELL.
const MAX_CELL = 20
const GAP = 3
const LABEL_WIDTH = 15
/** About how wide a week is where the chart picks its number of weeks. */
const FIT_WEEK = 16
/** The most weeks the chart shows: a year. */
export const MAX_HEATMAP_WEEKS = 53

/** How many weeks fit an element, to fill it with cells of an even size. */
export const useFittingWeeks = () => {
    const [weeks, setWeeks] = useState(HEATMAP_WEEKS)
    const ref = useCallback((el: HTMLElement | null) => {
        if (!el) return
        const fit = () => setWeeks(Math.min(MAX_HEATMAP_WEEKS, Math.max(HEATMAP_WEEKS, Math.floor((el.clientWidth - LABEL_WIDTH) / FIT_WEEK))))
        fit()
        const observer = new ResizeObserver(fit)
        observer.observe(el)
        return () => observer.disconnect()
    }, [])
    return { ref, weeks }
}

const isoDate = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`

/** The hovered cell and its box, relative to the chart. */
interface Hover {
    cell: Cell
    left: number
    right: number
    top: number
    chartWidth: number
}

interface Cell {
    date: Date
    key: string
    count: number
    level: number
}

/**
 * A GitHub-style grid of the notes created per day: one column per week,
 * Sunday on top, the current week last. Days with notes can be picked.
 */
const ActivityHeatmap = ({ activity, selectedDay, onSelectDay, weekCount = HEATMAP_WEEKS }: {
    activity: { date: string; count: number }[]
    /** YYYY-MM-DD */
    selectedDay: string | null
    /** Called with null when the selected day is picked again. */
    onSelectDay: (day: string | null) => void
    weekCount?: number
}) => {
    const { t, i18n } = useTranslation()
    const [hover, setHover] = useState<Hover | null>(null)

    const { weeks, total, months } = useMemo(() => {
        const counts = new Map(activity.map((a) => [a.date, a.count]))
        const today = new Date()
        today.setHours(0, 0, 0, 0)
        const start = new Date(today)
        start.setDate(today.getDate() - today.getDay() - (weekCount - 1) * 7)

        const max = Math.max(1, ...activity.map((a) => a.count))
        const monthFmt = new Intl.DateTimeFormat(i18n.language, { month: "short" })
        const weeks: (Cell | null)[][] = []
        const months: { col: number; label: string }[] = []
        let total = 0
        for (let w = 0; w < weekCount; w++) {
            const col: (Cell | null)[] = []
            for (let d = 0; d < 7; d++) {
                const date = new Date(start)
                date.setDate(start.getDate() + w * 7 + d)
                if (date > today) { col.push(null); continue }
                const key = isoDate(date)
                const count = counts.get(key) ?? 0
                total += count
                col.push({ date, key, count, level: count === 0 ? 0 : Math.min(4, Math.ceil((count / max) * 4)) })
                // A month label sits over the week holding its first day.
                if (date.getDate() === 1 || (w === 0 && d === 0)) {
                    months.push({ col: w, label: monthFmt.format(date) })
                }
            }
            weeks.push(col)
        }
        // Drop a label crowded by the next one (the first week's partial month).
        const spaced = months.filter((m, i) => !months[i + 1] || months[i + 1].col - m.col >= 3)
        return { weeks, total, months: spaced }
    }, [activity, i18n.language, weekCount])
    const maxWidth = LABEL_WIDTH + weekCount * (MAX_CELL + GAP)

    const dayFmt = useMemo(() => new Intl.DateTimeFormat(i18n.language, { month: "short", day: "numeric", weekday: "short" }), [i18n.language])
    const weekdayFmt = useMemo(() => new Intl.DateTimeFormat(i18n.language, { weekday: "narrow" }), [i18n.language])
    // 2023-01-01 was a Sunday: label Monday, Wednesday and Friday as GitHub does.
    const weekdayLabels = [1, 3, 5].map((d) => ({ row: d, label: weekdayFmt.format(new Date(2023, 0, 1 + d)) }))

    const showTooltip = (cell: Cell, el: HTMLElement) => setHover({
        cell,
        left: el.offsetLeft,
        right: el.offsetLeft + el.offsetWidth,
        top: el.offsetTop,
        chartWidth: (el.offsetParent as HTMLElement).offsetWidth,
    })

    // Near an edge the tooltip grows inward so it stays inside the card.
    const hoverAt = hover ? (hover.left + hover.right) / 2 / hover.chartWidth : 0
    const tooltip = hover && (hoverAt > 0.65 ? { left: hover.right, shift: "-translate-x-full" }
        : hoverAt < 0.35 ? { left: hover.left, shift: "" }
        : { left: (hover.left + hover.right) / 2, shift: "-translate-x-1/2" })

    return (
        <div className="flex flex-col gap-2">
            <p className="text-xs text-muted-foreground">
                {t("pages.home.activityTotal", { weeks: weekCount, count: total })}
            </p>
            <div className="relative" style={{ maxWidth }} onMouseLeave={() => setHover(null)}>
                {/* Row 1 holds the months and column 1 the weekdays; the rest is a week per column. */}
                <div
                    className="grid items-center text-[10px] text-muted-foreground"
                    style={{ gap: GAP, gridTemplateColumns: `${LABEL_WIDTH}px repeat(${weekCount}, minmax(0, 1fr))` }}
                    role="group"
                    aria-label={t("pages.home.activityTotal", { weeks: weekCount, count: total })}
                >
                    {months.map((m) => (
                        <span key={m.col} className="leading-4 whitespace-nowrap" style={{ gridRow: 1, gridColumn: m.col + 2 }} aria-hidden>{m.label}</span>
                    ))}
                    {weekdayLabels.map((w) => (
                        <span key={w.row} className="leading-none" style={{ gridRow: w.row + 2, gridColumn: 1 }} aria-hidden>{w.label}</span>
                    ))}
                    {weeks.map((col, w) => col.map((cell, d) => {
                        if (!cell) return null
                        // An empty day has nothing to show, unless it is picked already and may be unpicked.
                        // Not `disabled`, which would also suppress the tooltip.
                        const pickable = cell.count > 0 || cell.key === selectedDay
                        return <button
                            key={cell.key}
                            type="button"
                            aria-disabled={!pickable}
                            tabIndex={pickable ? undefined : -1}
                            aria-pressed={cell.key === selectedDay}
                            aria-label={`${t("pages.home.activityCell", { count: cell.count })} · ${dayFmt.format(cell.date)}`}
                            onClick={() => { if (pickable) onSelectDay(cell.key === selectedDay ? null : cell.key) }}
                            className={cn(
                                "aspect-square p-0 rounded-[2px] outline-none",
                                pickable ? "cursor-pointer" : "cursor-default",
                                LEVEL_CLASS[cell.level],
                                cell.key === selectedDay ? "ring-2 ring-gray-900 dark:ring-white"
                                    : hover?.cell.key === cell.key && "ring-1 ring-gray-500 dark:ring-gray-300",
                            )}
                            style={{ gridRow: d + 2, gridColumn: w + 2 }}
                            onMouseEnter={({ currentTarget }) => showTooltip(cell, currentTarget)}
                            onFocus={({ currentTarget }) => showTooltip(cell, currentTarget)}
                            onBlur={() => setHover(null)}
                        />
                    }))}
                </div>
                {hover && tooltip && (
                    <div
                        className={`absolute z-10 pointer-events-none -translate-y-full whitespace-nowrap rounded-md bg-gray-900 dark:bg-neutral-100 px-2 py-1 text-xs text-white dark:text-gray-900 shadow ${tooltip.shift}`}
                        style={{ left: tooltip.left, top: hover.top - 4 }}
                    >
                        <span className="font-medium tabular-nums">{t("pages.home.activityCell", { count: hover.cell.count })}</span>
                        <span className="opacity-70"> · {dayFmt.format(hover.cell.date)}</span>
                    </div>
                )}
            </div>
            <div className="flex items-center justify-end gap-1 text-[10px] text-muted-foreground" style={{ maxWidth }}>
                <span>{t("pages.home.less")}</span>
                {LEVEL_CLASS.map((c, i) => <span key={i} className={`size-3 rounded-[2px] ${c}`} />)}
                <span>{t("pages.home.more")}</span>
            </div>
        </div>
    )
}

export default ActivityHeatmap
