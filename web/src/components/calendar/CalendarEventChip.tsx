import { useMemo, useState } from "react"
import { CalendarDays } from "lucide-react"
import { useTranslation } from "react-i18next"
import { dayKey, formatEventTimes, isWithin, parseDay, type EventTimes } from "@/lib/event-times"
import { periodLabel, visibleDays } from "./calendar-grid"

/** The month an event starts in, with its days highlighted. */
const MiniCalendar = ({ times }: { times: EventTimes }) => {
    const { i18n } = useTranslation()
    const first = parseDay(times.date)
    const weekdayFmt = new Intl.DateTimeFormat(i18n.language, { weekday: "narrow" })
    const days = visibleDays("month", first)

    return (
        <div className="w-56 rounded-md border dark:border-neutral-700 bg-white dark:bg-neutral-900 p-2">
            <div className="text-center text-xs font-medium text-gray-700 dark:text-gray-200 mb-1.5">
                {periodLabel("month", first, i18n.language)}
            </div>
            <div className="grid grid-cols-7 gap-y-0.5 text-center">
                {days.slice(0, 7).map((d) => (
                    <div key={d.getDay()} className="text-[10px] text-muted-foreground font-medium py-0.5">{weekdayFmt.format(d)}</div>
                ))}
                {days.map((d) => {
                    const key = dayKey(d)
                    return (
                        <div key={key} className="flex items-center justify-center">
                            {d.getMonth() === first.getMonth() && (
                                <span className={`flex items-center justify-center w-6 h-6 text-xs rounded-full ${
                                    isWithin(times, key, key) ? "bg-blue-600 text-white font-semibold" : "text-muted-foreground dark:text-gray-300"
                                }`}>
                                    {d.getDate()}
                                </span>
                            )}
                        </div>
                    )
                })}
            </div>
        </div>
    )
}

/** A note's calendar block: its title and time, opening a small calendar when clicked. */
const CalendarEventChip = ({ title, times }: { title?: string; times: EventTimes }) => {
    const { i18n } = useTranslation()
    const [showCalendar, setShowCalendar] = useState(false)
    const when = useMemo(() => (times.date ? formatEventTimes(times, i18n.language) : ""), [times, i18n.language])
    if (!title && !when) return null

    return (
        <>
            <div className="flex flex-wrap items-center gap-1.5 py-1 cursor-pointer" onClick={() => setShowCalendar((s) => !s)}>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-gray-100 dark:bg-neutral-700 text-muted-foreground dark:text-gray-300 select-none">
                    <CalendarDays size={12} className="shrink-0" />
                    {title || when}
                </span>
                {title && when && <span className="text-xs text-muted-foreground tabular-nums select-none">{when}</span>}
            </div>
            {showCalendar && when && <div className="py-1"><MiniCalendar times={times} /></div>}
        </>
    )
}

export default CalendarEventChip
