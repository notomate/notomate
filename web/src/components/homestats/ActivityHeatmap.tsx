import { useMemo, useState } from "react"
import { useTranslation } from "react-i18next"

export const HEATMAP_WEEKS = 20

// One hue, light to dark: the reference sequential blue ramp (steps 150,
// 300, 500, 650). Dark mode gets its own steps, brightest for the most.
const LEVEL_CLASS = [
    "bg-neutral-100 dark:bg-neutral-800",
    "bg-[#b6d5f8] dark:bg-[#0f4a96]",
    "bg-[#6aabf1] dark:bg-[#1b64be]",
    "bg-[#2370cd] dark:bg-[#338ced]",
    "bg-[#0f4a96] dark:bg-[#84b9f3]",
]

const CELL = 10
const GAP = 2

const isoDate = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`

interface Cell {
    date: Date
    key: string
    count: number
    level: number
}

/**
 * A GitHub-style grid of the notes created per day: one column per week,
 * Sunday on top, the current week last.
 */
const ActivityHeatmap = ({ activity }: { activity: { date: string; count: number }[] }) => {
    const { t, i18n } = useTranslation()
    const [hover, setHover] = useState<{ cell: Cell; x: number; y: number } | null>(null)

    const { weeks, total, months } = useMemo(() => {
        const counts = new Map(activity.map((a) => [a.date, a.count]))
        const today = new Date()
        today.setHours(0, 0, 0, 0)
        const start = new Date(today)
        start.setDate(today.getDate() - today.getDay() - (HEATMAP_WEEKS - 1) * 7)

        const max = Math.max(1, ...activity.map((a) => a.count))
        const monthFmt = new Intl.DateTimeFormat(i18n.language, { month: "short" })
        const weeks: (Cell | null)[][] = []
        const months: { col: number; label: string }[] = []
        let total = 0
        for (let w = 0; w < HEATMAP_WEEKS; w++) {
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
    }, [activity, i18n.language])

    const dayFmt = useMemo(() => new Intl.DateTimeFormat(i18n.language, { month: "short", day: "numeric", weekday: "short" }), [i18n.language])
    const weekdayFmt = useMemo(() => new Intl.DateTimeFormat(i18n.language, { weekday: "narrow" }), [i18n.language])
    // 2023-01-01 was a Sunday: label Monday, Wednesday and Friday as GitHub does.
    const weekdayLabels = [1, 3, 5].map((d) => ({ row: d, label: weekdayFmt.format(new Date(2023, 0, 1 + d)) }))

    const labelWidth = 18
    const width = labelWidth + HEATMAP_WEEKS * (CELL + GAP)

    return (
        <div className="flex flex-col gap-2">
            <p className="text-xs text-muted-foreground">
                {t("pages.home.activityTotal", { weeks: HEATMAP_WEEKS, count: total })}
            </p>
            <div className="relative" style={{ width }} onMouseLeave={() => setHover(null)}>
                <div className="relative h-4 text-[10px] leading-4 text-muted-foreground" aria-hidden>
                    {months.map((m) => (
                        <span key={m.col} className="absolute" style={{ left: labelWidth + m.col * (CELL + GAP) }}>{m.label}</span>
                    ))}
                </div>
                <div className="flex" role="img" aria-label={t("pages.home.activityTotal", { weeks: HEATMAP_WEEKS, count: total })}>
                    <div className="relative shrink-0 text-[10px] text-muted-foreground" style={{ width: labelWidth }} aria-hidden>
                        {weekdayLabels.map((w) => (
                            <span key={w.row} className="absolute leading-none" style={{ top: w.row * (CELL + GAP) }}>{w.label}</span>
                        ))}
                    </div>
                    <div className="flex" style={{ gap: GAP }}>
                        {weeks.map((col, w) => (
                            <div key={w} className="flex flex-col" style={{ gap: GAP }}>
                                {col.map((cell, d) => cell ? (
                                    <div
                                        key={d}
                                        className={`rounded-[2px] ${LEVEL_CLASS[cell.level]} ${hover?.cell.key === cell.key ? "ring-1 ring-gray-500 dark:ring-gray-300" : ""}`}
                                        style={{ width: CELL, height: CELL }}
                                        // Placed from the grid position, below the 16px month row.
                                        onMouseEnter={() => setHover({ cell, x: labelWidth + w * (CELL + GAP) + CELL / 2, y: 16 + d * (CELL + GAP) })}
                                    />
                                ) : (
                                    <div key={d} style={{ width: CELL, height: CELL }} />
                                ))}
                            </div>
                        ))}
                    </div>
                </div>
                <div className="absolute inset-0 pointer-events-none">
                    {hover && (
                        <div
                            className={`absolute z-10 -translate-y-full whitespace-nowrap rounded-md bg-gray-900 dark:bg-neutral-100 px-2 py-1 text-xs text-white dark:text-gray-900 shadow ${
                                // Near an edge the tooltip grows inward so it stays inside the card.
                                hover.x > width * 0.65 ? "-translate-x-full" : hover.x < width * 0.35 ? "" : "-translate-x-1/2"}`}
                            style={{ left: hover.x > width * 0.65 ? hover.x + CELL / 2 : hover.x < width * 0.35 ? hover.x - CELL / 2 : hover.x, top: hover.y - 4 }}
                        >
                            <span className="font-medium tabular-nums">{t("pages.home.activityCell", { count: hover.cell.count })}</span>
                            <span className="opacity-70"> · {dayFmt.format(hover.cell.date)}</span>
                        </div>
                    )}
                </div>
            </div>
            <div className="flex items-center justify-end gap-1 text-[10px] text-muted-foreground" style={{ width }}>
                <span>{t("pages.home.less")}</span>
                {LEVEL_CLASS.map((c, i) => <span key={i} className={`rounded-[2px] ${c}`} style={{ width: CELL, height: CELL }} />)}
                <span>{t("pages.home.more")}</span>
            </div>
        </div>
    )
}

export default ActivityHeatmap
