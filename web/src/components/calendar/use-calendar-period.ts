import { useMemo, useState } from "react"
import { useTranslation } from "react-i18next"
import { dayKey, parseDay } from "@/lib/event-times"
import { parseCalendarMode, periodLabel, periodOf, visibleDays, type CalendarMode } from "./calendar-grid"

/** Remembers the last mode: month, week or day. */
const MODE_KEY = "notomate:calendar-mode"

const readStored = (key: string) => {
    try {
        return localStorage.getItem(key)
    } catch {
        return null
    }
}

const store = (key: string, value: string) => {
    try {
        localStorage.setItem(key, value)
    } catch {
        // Storage is unavailable; the choice lasts until the view closes.
    }
}

/**
 * What a calendar shows: its mode, its month, week or day, and the day picked in it.
 * One embedded in a note always starts by month and leaves the remembered mode alone.
 */
export function useCalendarPeriod({ embedded = false, initialDate }: { embedded?: boolean; initialDate?: Date } = {}) {
    const { i18n } = useTranslation()
    const [mode, setMode] = useState<CalendarMode>(() => (embedded ? "month" : parseCalendarMode(readStored(MODE_KEY))))
    const [date, setDate] = useState(() => initialDate ?? new Date())
    const [selectedDay, setSelectedDay] = useState<string | null>(null)

    const changeDate = (d: Date) => {
        setDate(d)
        setSelectedDay(null)
    }
    // Opens the week or day of the picked day.
    const changeMode = (m: CalendarMode) => {
        if (m === mode) return
        setMode(m)
        if (!embedded) store(MODE_KEY, m)
        if (selectedDay) changeDate(parseDay(selectedDay))
    }

    const days = useMemo(() => visibleDays(mode, date), [mode, date])
    // The days to list: the picked one, otherwise the month, week or day itself.
    const [from, to] = selectedDay ? [selectedDay, selectedDay] : periodOf(mode, date).map(dayKey)
    const title = selectedDay
        ? new Intl.DateTimeFormat(i18n.language, { dateStyle: "full" }).format(parseDay(selectedDay))
        : periodLabel(mode, date, i18n.language)

    return { mode, date, selectedDay, setSelectedDay, changeDate, changeMode, days, from, to, title }
}

export type CalendarPeriod = ReturnType<typeof useCalendarPeriod>
