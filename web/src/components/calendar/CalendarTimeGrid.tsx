import { useEffect, useLayoutEffect, useMemo, useRef } from "react"
import { useTranslation } from "react-i18next"
import { cn } from "@/lib/utils"
import { DAY_MINUTES, dayKey, minutesOn, type EventTimes } from "@/lib/event-times"
import CalendarEvent from "./CalendarEvent"
import CalendarNoteDot from "./CalendarNoteDot"
import type { CalendarEntry } from "./calendar-entries"

const HOUR_HEIGHT = 48
/** How many minutes a dot covers, with a little room around it. */
const DOT_MINUTES = 15
/** The least an event covers, so its title fits. */
const MIN_EVENT_MINUTES = 25
/** The hour scrolled to when nothing is earlier. */
const FIRST_HOUR = 8

interface CalendarTimeGridProps {
    /** One day, or the seven of a week. */
    days: Date[]
    byDay: Map<string, CalendarEntry[]>
    selectedDay: string | null
    /** Makes the days clickable. */
    onSelectDay?: (day: string | null) => void
    /** Makes the events clickable. */
    onEventClick?: (id: string) => void
    selectedEventId?: string
    /** Called with the note, and the day it is on, when its dot is clicked. */
    onToggleNote?: (id: string, day: string) => void
    selectedNoteId?: string | null
    /** Keeps the small-screen height at any width. */
    embedded?: boolean
}

interface Placed {
    entry: CalendarEntry
    start: number
    end: number
    column: number
    columns: number
}

/** Puts entries side by side where they overlap. */
function layOut(entries: Pick<Placed, "entry" | "start" | "end">[]): Placed[] {
    const placed = entries.map((e) => ({ ...e, column: 0, columns: 1 })).sort((a, b) => a.start - b.start || b.end - a.end)
    let group: Placed[] = []
    let ends: number[] = []
    for (const p of placed) {
        // Nothing still running: a new group of overlapping entries starts.
        if (ends.every((end) => end <= p.start)) {
            group = []
            ends = []
        }
        const free = ends.findIndex((end) => end <= p.start)
        p.column = free < 0 ? ends.length : free
        ends[p.column] = p.end
        group.push(p)
        for (const g of group) g.columns = ends.length
    }
    return placed
}

/** Starts a little earlier at the end of the day, to be kept whole. */
const atLeast = (minutes: number, { start, end }: { start: number; end: number }) => {
    const from = Math.min(start, DAY_MINUTES - minutes)
    return { start: from, end: Math.max(end, from + minutes) }
}

/** The event's times on that day: only its start or end when it goes on to, or comes from, another day. */
const timeOn = ({ date, end_date, start_time = "", end_time }: EventTimes, day: string) => {
    if (!end_date || end_date <= date) return end_time ? `${start_time}–${end_time}` : start_time
    return day === date ? `${start_time} –` : `– ${end_time}`
}

const layOutDay = (day: string, entries: CalendarEntry[]) => {
    const events = layOut(entries.flatMap((entry) => {
        const at = entry.createdAt ? null : minutesOn(entry.times, day)
        return at ? [{ entry, ...atLeast(MIN_EVENT_MINUTES, at) }] : []
    }))
    const dots = layOut(entries.flatMap((entry) => {
        if (!entry.createdAt) return []
        const start = entry.createdAt.getHours() * 60 + entry.createdAt.getMinutes()
        return [{ entry, ...atLeast(DOT_MINUTES, { start, end: start }) }]
    })).map((dot) => ({ ...dot, besideEvent: events.some((ev) => dot.start < ev.end && ev.start < dot.end) }))
    return {
        allDay: entries.filter((e) => !e.createdAt && !minutesOn(e.times, day)),
        events,
        dots,
        // Events leave room at their end for the dots of notes created meanwhile.
        dotStrip: dots.some((dot) => dot.besideEvent),
    }
}

/**
 * A week or a day by the hour. Events without a time, and the days in the middle of a
 * longer one, sit in the all-day row; notes are dots at the time they were created.
 */
const CalendarTimeGrid = ({ days, byDay, selectedDay, onSelectDay, onEventClick, selectedEventId, onToggleNote, selectedNoteId, embedded }: CalendarTimeGridProps) => {
    const { t, i18n } = useTranslation()
    const scrollRef = useRef<HTMLDivElement>(null)
    const headerRef = useRef<HTMLDivElement>(null)
    const today = dayKey(new Date())
    const columns = useMemo(() => days.map((d) => {
        const key = dayKey(d)
        return { date: d, key, ...layOutDay(key, byDay.get(key) ?? []) }
    }), [days, byDay])

    // An event running since the day before doesn't count.
    const firstHour = Math.min(FIRST_HOUR, ...columns.flatMap((c) =>
        [...c.events, ...c.dots].filter((p) => p.entry.times.date === c.key).map((p) => Math.floor(p.start / 60))))
    const firstDay = columns[0].key
    useEffect(() => {
        scrollRef.current?.scrollTo({ top: firstHour * HOUR_HEIGHT })
    }, [firstHour, firstDay])

    // Its height depends on the all-day events.
    useLayoutEffect(() => {
        scrollRef.current?.style.setProperty("--grid-header", `${headerRef.current?.offsetHeight ?? 0}px`)
    }, [columns])

    const weekdayFmt = new Intl.DateTimeFormat(i18n.language, { weekday: "short" })
    const timeFmt = new Intl.DateTimeFormat(i18n.language, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
    const gridStyle = { gridTemplateColumns: `3rem repeat(${days.length}, minmax(0, 1fr))` }
    const single = days.length === 1
    // The header's button does the same for the keyboard.
    const pick = (key: string) => onSelectDay && (() => onSelectDay(key === selectedDay ? null : key))
    const dayClass = (key: string) => cn(onSelectDay && "cursor-pointer", key === selectedDay && "bg-blue-50 dark:bg-blue-900/30")
    const line = "border-neutral-100 dark:border-neutral-700/60"

    return (
        // One scroller for the header and the hours, so their columns stay aligned.
        <div ref={scrollRef} className={cn("isolate h-80 overflow-y-auto", !embedded && "lg:h-[40.5rem]")}>
            <div ref={headerRef} className="sticky top-0 z-10 bg-white dark:bg-neutral-900 border-b border-neutral-200 dark:border-neutral-700">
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
                            className={cn("min-h-6 p-0.5 flex flex-col gap-0.5 border-s", line, dayClass(key))}
                        >
                            {allDay.map((e) => <CalendarEvent key={e.id} entry={e} onClick={onEventClick} selected={e.id === selectedEventId} />)}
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
                {columns.map(({ key, events, dots, dotStrip }) => (
                    <div
                        key={key}
                        onClick={pick(key)}
                        className={cn("relative border-s", line, key === today && "bg-blue-50/40 dark:bg-blue-900/10", dayClass(key))}
                    >
                        {Array.from({ length: 24 }, (_, hour) => (
                            <div key={hour} style={{ height: HOUR_HEIGHT }} className={cn("border-b", line)} />
                        ))}
                        {events.map(({ entry, start, end, column, columns: count }) => {
                            const width = `(100% - ${dotStrip ? "0.875rem" : "0.125rem"}) / ${count}`
                            return (
                                <div
                                    key={entry.id}
                                    // Opaque, so the hour lines don't cross the event's own light color.
                                    className="absolute rounded bg-white dark:bg-neutral-900"
                                    style={{
                                        top: (start / 60) * HOUR_HEIGHT + 1,
                                        height: ((end - start) / 60) * HOUR_HEIGHT - 2,
                                        insetInlineStart: `calc(1px + ${width} * ${column})`,
                                        width: `calc(${width} - 1px)`,
                                    }}
                                >
                                    <CalendarEvent time={timeOn(entry.times, key)} entry={entry} onClick={onEventClick} selected={entry.id === selectedEventId} />
                                </div>
                            )
                        })}
                        {dots.map(({ entry, start, column, columns: count, besideEvent }) => (
                            <CalendarNoteDot
                                key={entry.id}
                                entry={entry}
                                title={`${timeFmt.format(entry.createdAt)} ${entry.title}`}
                                onToggle={onToggleNote}
                                selected={entry.id === selectedNoteId}
                                className="absolute p-1 -m-1"
                                style={{
                                    top: (start / 60) * HOUR_HEIGHT + 2,
                                    ...(besideEvent
                                        ? { insetInlineEnd: "0.1875rem" }
                                        // Side by side from the start of a day, around the middle of a week's
                                        // column; closer together when they would not fit.
                                        : {
                                            insetInlineStart: single
                                                ? `calc(0.5rem + ${column} * min(0.75rem, 90% / ${count}))`
                                                : `calc(50% - 0.25rem + ${column - (count - 1) / 2} * min(0.75rem, 90% / ${count}))`,
                                        }),
                                }}
                            />
                        ))}
                    </div>
                ))}
            </div>
        </div>
    )
}

export default CalendarTimeGrid
