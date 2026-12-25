import { useEffect, useMemo, useRef } from "react"
import { useTranslation } from "react-i18next"
import { cn } from "@/lib/utils"
import { dayKey } from "./calendar-grid"
import { dotClass, type CalendarEntry } from "./calendar-entries"

const HOUR_HEIGHT = 48
/** How many minutes a dot covers, with a little room around it. */
const DOT_MINUTES = 15
const DAY_MINUTES = 24 * 60
/** The hour scrolled to when nothing is earlier. */
const FIRST_HOUR = 8

interface NoteTimeGridProps {
    /** One day, or the seven of a week. */
    days: Date[]
    byDay: Map<string, CalendarEntry[]>
    selectedDay: string | null
    /** Makes the days clickable. */
    onSelectDay?: (day: string | null) => void
}

/** Places a day's timed entries, side by side where they overlap. */
function layOut(entries: CalendarEntry[]) {
    const placed = entries
        .filter((e) => e.byNoteDate)
        .map((entry) => {
            const at = new Date(entry.note.created_at ?? "")
            // Kept whole at the end of the day.
            return { entry, at, start: Math.min(at.getHours() * 60 + at.getMinutes(), DAY_MINUTES - DOT_MINUTES), column: 0, columns: 1 }
        })
        .sort((a, b) => a.start - b.start)
    let group: typeof placed = []
    let ends: number[] = []
    for (const p of placed) {
        // Nothing still running: a new group of overlapping entries starts.
        if (ends.every((end) => end <= p.start)) {
            group = []
            ends = []
        }
        const free = ends.findIndex((end) => end <= p.start)
        p.column = free < 0 ? ends.length : free
        ends[p.column] = p.start + DOT_MINUTES
        group.push(p)
        for (const g of group) g.columns = ends.length
    }
    return placed
}

/**
 * A week or a day by the hour, like the calendar view object's. Calendar blocks
 * have no time, so their dots sit in the all-day row; notes' sit at the time they were created.
 */
const NoteTimeGrid = ({ days, byDay, selectedDay, onSelectDay }: NoteTimeGridProps) => {
    const { t, i18n } = useTranslation()
    const scrollRef = useRef<HTMLDivElement>(null)
    const today = dayKey(new Date())
    const columns = useMemo(() => days.map((d) => {
        const key = dayKey(d)
        const entries = byDay.get(key) ?? []
        return { date: d, key, allDay: entries.filter((e) => !e.byNoteDate), timed: layOut(entries) }
    }), [days, byDay])

    const firstHour = Math.min(FIRST_HOUR, ...columns.flatMap((c) => c.timed.map((p) => Math.floor(p.start / 60))))
    const firstDay = columns[0].key
    useEffect(() => {
        scrollRef.current?.scrollTo({ top: firstHour * HOUR_HEIGHT })
    }, [firstHour, firstDay])

    const weekdayFmt = new Intl.DateTimeFormat(i18n.language, { weekday: "short" })
    const timeFmt = new Intl.DateTimeFormat(i18n.language, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
    const gridStyle = { gridTemplateColumns: `3rem repeat(${days.length}, minmax(0, 1fr))` }
    const single = days.length === 1
    // The header's button does the same for the keyboard.
    const pick = (key: string) => onSelectDay && (() => onSelectDay(key === selectedDay ? null : key))
    const dayClass = (key: string) => cn(onSelectDay && "cursor-pointer", key === selectedDay && "bg-blue-50 dark:bg-blue-900/30")
    const line = "border-neutral-100 dark:border-neutral-800"

    return (
        // One scroller for the header and the hours, so their columns stay aligned.
        <div ref={scrollRef} className="isolate h-80 lg:h-[40.5rem] overflow-y-auto">
            <div className="sticky top-0 z-10 bg-white dark:bg-neutral-900 border-b border-neutral-200 dark:border-neutral-800">
                <div className="grid" style={gridStyle}>
                    <div />
                    {columns.map(({ date, key }) => {
                        const content = (
                            <>
                                <span className="block text-[11px] text-muted-foreground">{weekdayFmt.format(date)}</span>
                                <span className={cn(
                                    "inline-block text-xs leading-5 min-w-5 rounded-full tabular-nums",
                                    key === today ? "bg-blue-600 text-white" : "text-gray-800 dark:text-gray-200",
                                )}>
                                    {date.getDate()}
                                </span>
                            </>
                        )
                        const className = cn("py-1 text-center border-s", line, key === selectedDay && "bg-blue-50 dark:bg-blue-900/30")
                        return onSelectDay ? (
                            <button
                                key={key}
                                type="button"
                                aria-pressed={key === selectedDay}
                                onClick={pick(key)}
                                className={cn(className, key !== selectedDay && "hover:bg-neutral-50 dark:hover:bg-neutral-800/60")}
                            >
                                {content}
                            </button>
                        ) : <div key={key} className={className}>{content}</div>
                    })}
                </div>
                <div className={cn("grid border-t max-h-32 overflow-y-auto", line)} style={gridStyle}>
                    <div className="p-1 text-[11px] leading-4 text-muted-foreground break-words">{t("views.allDay")}</div>
                    {columns.map(({ key, allDay }) => (
                        <div
                            key={key}
                            onClick={pick(key)}
                            className={cn("min-h-6 p-1 flex flex-wrap content-center items-center gap-1 border-s", single ? "ps-2" : "justify-center", line, dayClass(key))}
                        >
                            {allDay.map((e, i) => <span key={`${e.note.id}-${i}`} title={e.title} className={dotClass(e)} />)}
                        </div>
                    ))}
                </div>
            </div>
            <div className="grid" style={gridStyle}>
                <div>
                    {Array.from({ length: 24 }, (_, hour) => (
                        <div key={hour} style={{ height: HOUR_HEIGHT }} className={cn("border-b pt-0.5 text-center text-[11px] text-muted-foreground tabular-nums", line)}>
                            {String(hour).padStart(2, "0")}:00
                        </div>
                    ))}
                </div>
                {columns.map(({ key, timed }) => (
                    <div
                        key={key}
                        onClick={pick(key)}
                        className={cn("relative border-s", line, key === today && "bg-blue-50/40 dark:bg-blue-900/10", dayClass(key))}
                    >
                        {Array.from({ length: 24 }, (_, hour) => (
                            <div key={hour} style={{ height: HOUR_HEIGHT }} className={cn("border-b", line)} />
                        ))}
                        {timed.map(({ entry, at, start, column, columns: count }) => (
                            <span
                                key={entry.note.id}
                                title={`${timeFmt.format(at)} ${entry.title}`}
                                className={cn(dotClass(entry), "absolute")}
                                style={{
                                    top: (start / 60) * HOUR_HEIGHT + 2,
                                    // Side by side from the start of a day, around the middle of a week's
                                    // column; closer together when they would not fit.
                                    insetInlineStart: single
                                        ? `calc(0.5rem + ${column} * min(0.75rem, 90% / ${count}))`
                                        : `calc(50% - 0.25rem + ${column - (count - 1) / 2} * min(0.75rem, 90% / ${count}))`,
                                }}
                            />
                        ))}
                    </div>
                ))}
            </div>
        </div>
    )
}

export default NoteTimeGrid
