import { useMemo } from "react"
import { ChevronLeft, ChevronRight } from "lucide-react"
import { useTranslation } from "react-i18next"
import { cn } from "@/lib/utils"
import { dayKey } from "@/lib/event-times"
import CalendarEvent from "./CalendarEvent"
import CalendarNoteDot from "./CalendarNoteDot"
import CalendarTimeGrid from "./CalendarTimeGrid"
import { entriesByDay, type CalendarEntry } from "./calendar-entries"
import { periodLabel, shiftDate, visibleDays, type CalendarMode } from "./calendar-grid"

/** The most events and notes a day of the month shows; the rest are counted. */
const MAX_EVENTS = 3
const MAX_DOTS = 3

const MODES: CalendarMode[] = ["month", "week", "day"]
const PREV_LABEL = { month: "noteViews.prevMonth", week: "views.previousWeek", day: "noteViews.prevDay" }
const NEXT_LABEL = { month: "noteViews.nextMonth", week: "views.nextWeek", day: "noteViews.nextDay" }

interface CalendarProps {
    mode: CalendarMode
    onModeChange: (mode: CalendarMode) => void
    /** Any day in the month or week shown, or the day itself. */
    date: Date
    onDateChange: (date: Date) => void
    entries: CalendarEntry[]
    selectedDay: string | null
    onSelectDay: (day: string | null) => void
    /** Makes the events clickable, apart from the day they are on. */
    onEventClick?: (id: string) => void
    selectedEventId?: string
    /** Called with the note, and the day it is on, when its dot is clicked. */
    onToggleNote?: (id: string, day: string) => void
    selectedNoteId?: string | null
    loading?: boolean
    /** Inside a note's own frame: no border, and the small-screen height at any width. */
    embedded?: boolean
}

/**
 * Events, and notes on the day they were created, by month, week or day;
 * clicking a day of a month or week narrows the list beside it to that day, and a note's dot to that note.
 */
const Calendar = ({ mode, onModeChange, date, onDateChange, entries, selectedDay, onSelectDay, onEventClick, selectedEventId, onToggleNote, selectedNoteId, loading, embedded }: CalendarProps) => {
    const { t, i18n } = useTranslation()
    const days = useMemo(() => visibleDays(mode, date), [mode, date])
    const today = dayKey(new Date())
    const byDay = useMemo(() => entriesByDay(entries, days), [entries, days])

    const label = periodLabel(mode, date, i18n.language)
    const weekdayFmt = new Intl.DateTimeFormat(i18n.language, { weekday: "short" })
    const hoverClass = "hover:bg-neutral-100 dark:hover:bg-neutral-800"
    const activeClass = "bg-neutral-200 dark:bg-neutral-700 text-gray-900 dark:text-gray-100"

    return (
        <div className={cn("bg-white dark:bg-neutral-900 overflow-hidden", !embedded && "rounded-lg border border-neutral-200 dark:border-neutral-700")}>
            {/* The label on the left and every control on the right; the label is cut short when they do not all fit. */}
            <div className="flex items-center gap-2 ps-3 pe-2 py-2 border-b border-neutral-200 dark:border-neutral-700">
                <h2 className="flex-1 min-w-0 flex items-center gap-2 text-sm font-medium text-gray-900 dark:text-gray-100">
                    <span className="truncate" title={label}>{label}</span>
                    {loading && <span className="shrink-0 w-2 h-2 rounded-full bg-blue-400 animate-pulse" />}
                </h2>
                <div className="shrink-0 flex items-center">
                    <button
                        type="button"
                        onClick={() => onDateChange(shiftDate(mode, date, -1))}
                        title={t(PREV_LABEL[mode])}
                        aria-label={t(PREV_LABEL[mode])}
                        className={cn("p-1.5 rounded-md text-muted-foreground", hoverClass)}
                    >
                        <ChevronLeft size={18} className="rtl:rotate-180" />
                    </button>
                    <button
                        type="button"
                        onClick={() => onDateChange(new Date())}
                        className={cn("px-2 py-1 rounded-md text-xs text-gray-700 dark:text-gray-200", hoverClass)}
                    >
                        {t("noteViews.today")}
                    </button>
                    <button
                        type="button"
                        onClick={() => onDateChange(shiftDate(mode, date, 1))}
                        title={t(NEXT_LABEL[mode])}
                        aria-label={t(NEXT_LABEL[mode])}
                        className={cn("p-1.5 rounded-md text-muted-foreground", hoverClass)}
                    >
                        <ChevronRight size={18} className="rtl:rotate-180" />
                    </button>
                </div>
                <div role="group" aria-label={t("noteViews.switchView")} className="shrink-0 inline-flex rounded-md border border-neutral-200 dark:border-neutral-700 p-0.5 gap-0.5">
                    {MODES.map((m) => (
                        <button
                            key={m}
                            type="button"
                            onClick={() => onModeChange(m)}
                            aria-pressed={mode === m}
                            className={cn("px-2 py-0.5 rounded text-xs transition-colors", mode === m ? activeClass : cn("text-muted-foreground", hoverClass))}
                        >
                            {t(`views.${m}`)}
                        </button>
                    ))}
                </div>
            </div>
            {mode !== "month" ? (
                <CalendarTimeGrid
                    days={days}
                    byDay={byDay}
                    selectedDay={selectedDay}
                    onSelectDay={mode === "week" ? onSelectDay : undefined}
                    onEventClick={onEventClick}
                    selectedEventId={selectedEventId}
                    onToggleNote={onToggleNote}
                    selectedNoteId={selectedNoteId}
                    embedded={embedded}
                />
            ) : (
                <>
                    <div className="grid grid-cols-7 text-center text-[11px] text-muted-foreground border-b border-neutral-200 dark:border-neutral-700">
                        {days.slice(0, 7).map((d) => (
                            <div key={d.getDay()} className="py-1">{weekdayFmt.format(d)}</div>
                        ))}
                    </div>
                    <div className="grid grid-cols-7">
                        {days.map((d, i) => {
                            const key = dayKey(d)
                            const dayEntries = byDay.get(key) ?? []
                            const inMonth = d.getMonth() === date.getMonth()
                            const selected = key === selectedDay
                            const events = dayEntries.filter((e) => !e.createdAt)
                            const dots = dayEntries.filter((e) => e.createdAt).slice(0, MAX_DOTS)
                            const hidden = dayEntries.length - Math.min(events.length, MAX_EVENTS) - dots.length
                            return (
                                // The date's button does the same for the keyboard; events may be buttons too.
                                <div
                                    key={key}
                                    onClick={() => onSelectDay(selected ? null : key)}
                                    title={dayEntries.map((e) => e.title).join("\n") || undefined}
                                    className={`cursor-pointer min-h-16 ${embedded ? "" : "lg:min-h-[6.5rem]"} p-1 flex flex-col items-stretch gap-0.5 border-neutral-100 dark:border-neutral-700/60 ${i % 7 ? "border-l" : ""} ${i >= 7 ? "border-t" : ""} ${selected ? "bg-blue-50 dark:bg-blue-900/30" : "hover:bg-neutral-50 dark:hover:bg-neutral-800/60"}`}
                                >
                                    <button
                                        type="button"
                                        aria-pressed={selected}
                                        className={`self-center text-xs leading-5 w-5 text-center rounded-full tabular-nums ${key === today ? "bg-blue-600 text-white" : inMonth ? "text-gray-800 dark:text-gray-200" : "text-gray-400 dark:text-neutral-500"}`}
                                    >
                                        {d.getDate()}
                                    </button>
                                    {events.slice(0, MAX_EVENTS).map((e) => (
                                        <CalendarEvent key={e.id} entry={e} onClick={onEventClick} selected={e.id === selectedEventId} />
                                    ))}
                                    {(dots.length > 0 || hidden > 0) && (
                                        // The dots' buttons reach into the room left below them.
                                        <span className="grow min-h-2.5 max-h-6 flex justify-center">
                                            {dots.map((e) => (
                                                <CalendarNoteDot
                                                    key={e.id}
                                                    entry={e}
                                                    title={e.title}
                                                    onToggle={onToggleNote}
                                                    selected={e.id === selectedNoteId}
                                                    className="w-3 only:w-7 flex justify-center pt-0.5 lg:pt-px"
                                                />
                                            ))}
                                            {hidden > 0 && (
                                                <span className="shrink-0 text-[10px] leading-none text-muted-foreground tabular-nums">+{hidden}</span>
                                            )}
                                        </span>
                                    )}
                                </div>
                            )
                        })}
                    </div>
                </>
            )}
        </div>
    )
}

export default Calendar
