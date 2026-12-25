import { useMemo } from "react"
import { ChevronLeft, ChevronRight, FileText } from "lucide-react"
import { useTranslation } from "react-i18next"
import type { SearchNote } from "@/api/search"
import { cn } from "@/lib/utils"
import NoteTimeGrid from "./NoteTimeGrid"
import { entriesByDay, eventClass, noteDotClass } from "./calendar-entries"
import { dayKey, periodLabel, shiftDate, visibleDays, type CalendarMode } from "./calendar-grid"

/** The most events and notes a day of the month shows; the rest are counted. */
const MAX_EVENTS = 3
const MAX_DOTS = 3

const MODES: CalendarMode[] = ["month", "week", "day"]
const PREV_LABEL = { month: "noteViews.prevMonth", week: "views.previousWeek", day: "noteViews.prevDay" }
const NEXT_LABEL = { month: "noteViews.nextMonth", week: "views.nextWeek", day: "noteViews.nextDay" }

interface NoteCalendarProps {
    mode: CalendarMode
    onModeChange: (mode: CalendarMode) => void
    /** Any day in the month or week shown, or the day itself. */
    date: Date
    onDateChange: (date: Date) => void
    notes: SearchNote[]
    /** Also puts each note on the day it was created. */
    showNoteDates: boolean
    onShowNoteDatesChange: (show: boolean) => void
    selectedDay: string | null
    onSelectDay: (day: string | null) => void
    loading?: boolean
}

/**
 * The notes' calendar blocks and, optionally, creation dates by month, week or
 * day; clicking a day of a month or week narrows the note list to it.
 */
const NoteCalendar = ({ mode, onModeChange, date, onDateChange, notes, showNoteDates, onShowNoteDatesChange, selectedDay, onSelectDay, loading }: NoteCalendarProps) => {
    const { t, i18n } = useTranslation()
    const days = useMemo(() => visibleDays(mode, date), [mode, date])
    const today = dayKey(new Date())
    const byDay = useMemo(() => entriesByDay(notes, showNoteDates, t("editor.titlePlaceholder")), [notes, showNoteDates, t])

    const weekdayFmt = new Intl.DateTimeFormat(i18n.language, { weekday: "short" })
    const hoverClass = "hover:bg-neutral-100 dark:hover:bg-neutral-800"
    const activeClass = "bg-neutral-200 dark:bg-neutral-700 text-gray-900 dark:text-gray-100"

    return (
        <div className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 overflow-hidden">
            {/* The label on the left and every control on the right, the last ones on a second row below lg. */}
            <div className="flex flex-wrap items-center justify-end gap-x-2 gap-y-1 ps-3 pe-2 py-2 border-b border-neutral-200 dark:border-neutral-800">
                <h2 className="me-auto text-sm font-medium text-gray-900 dark:text-gray-100">
                    {periodLabel(mode, date, i18n.language)}
                    {loading && <span className="ms-2 inline-block w-2 h-2 rounded-full bg-blue-400 animate-pulse align-middle" />}
                </h2>
                <div className="flex items-center">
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
                <div className="w-full lg:w-auto flex items-center justify-end gap-2">
                    <button
                        type="button"
                        onClick={() => onShowNoteDatesChange(!showNoteDates)}
                        aria-pressed={showNoteDates}
                        aria-label={t("noteViews.noteDates")}
                        title={t("noteViews.noteDatesHint")}
                        className={cn(
                            "p-1.5 rounded-md transition-colors",
                            showNoteDates ? activeClass : cn("text-muted-foreground", hoverClass),
                        )}
                    >
                        <FileText size={16} />
                    </button>
                    <div role="group" aria-label={t("noteViews.switchView")} className="inline-flex rounded-md border border-neutral-200 dark:border-neutral-700 p-0.5 gap-0.5">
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
            </div>
            {mode !== "month" ? (
                <NoteTimeGrid
                    days={days}
                    byDay={byDay}
                    selectedDay={selectedDay}
                    onSelectDay={mode === "week" ? onSelectDay : undefined}
                />
            ) : (
                <>
                    <div className="grid grid-cols-7 text-center text-[11px] text-muted-foreground border-b border-neutral-200 dark:border-neutral-800">
                        {days.slice(0, 7).map((d) => (
                            <div key={d.getDay()} className="py-1">{weekdayFmt.format(d)}</div>
                        ))}
                    </div>
                    <div className="grid grid-cols-7">
                        {days.map((d, i) => {
                            const key = dayKey(d)
                            const entries = byDay.get(key) ?? []
                            const inMonth = d.getMonth() === date.getMonth()
                            const selected = key === selectedDay
                            const events = entries.filter((e) => !e.byNoteDate)
                            const dots = entries.filter((e) => e.byNoteDate).slice(0, MAX_DOTS)
                            const hidden = entries.length - Math.min(events.length, MAX_EVENTS) - dots.length
                            return (
                                <button
                                    key={key}
                                    type="button"
                                    onClick={() => onSelectDay(selected ? null : key)}
                                    aria-pressed={selected}
                                    title={entries.map((e) => e.title).join("\n") || undefined}
                                    className={`min-h-16 lg:min-h-[6.5rem] p-1 flex flex-col items-stretch gap-0.5 border-neutral-100 dark:border-neutral-800 ${i % 7 ? "border-l" : ""} ${i >= 7 ? "border-t" : ""} ${selected ? "bg-blue-50 dark:bg-blue-900/30" : "hover:bg-neutral-50 dark:hover:bg-neutral-800/60"}`}
                                >
                                    <span
                                        className={`self-center text-xs leading-5 w-5 text-center rounded-full tabular-nums ${key === today ? "bg-blue-600 text-white" : inMonth ? "text-gray-800 dark:text-gray-200" : "text-gray-400 dark:text-gray-600"}`}
                                    >
                                        {d.getDate()}
                                    </span>
                                    {events.slice(0, MAX_EVENTS).map((e, j) => (
                                        <span key={`${e.note.id}-${j}`} className={eventClass}>{e.title}</span>
                                    ))}
                                    {(dots.length > 0 || hidden > 0) && (
                                        <span className="h-2.5 flex items-center justify-center gap-0.5 lg:gap-1">
                                            {dots.map((e) => <span key={e.note.id} className={noteDotClass} />)}
                                            {hidden > 0 && (
                                                <span className="text-[10px] leading-none text-muted-foreground tabular-nums">+{hidden}</span>
                                            )}
                                        </span>
                                    )}
                                </button>
                            )
                        })}
                    </div>
                </>
            )}
        </div>
    )
}

export default NoteCalendar
