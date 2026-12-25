/** Local YYYY-MM-DD for a date, matching the calendar block's stored day. */
export const dayKey = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`

/** The local day a note was created, the date its card shows. */
export const createdDay = (note: { created_at?: string }) => dayKey(new Date(note.created_at ?? ""))

export type CalendarMode = "month" | "week" | "day"

export const parseCalendarMode = (v: string | null): CalendarMode => (v === "week" || v === "day" ? v : "month")

const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)

/** The days on screen (weeks start on Sunday): a month's six weeks, a week or a day. */
export function visibleDays(mode: CalendarMode, date: Date): Date[] {
    if (mode === "day") return [addDays(date, 0)]
    const first = mode === "month" ? new Date(date.getFullYear(), date.getMonth(), 1) : date
    const start = addDays(first, -first.getDay())
    return Array.from({ length: mode === "month" ? 42 : 7 }, (_, i) => addDays(start, i))
}

/** The first and last day of the month, week or day itself, without a month's leading and trailing days. */
export function periodOf(mode: CalendarMode, date: Date): [Date, Date] {
    if (mode === "month") {
        return [new Date(date.getFullYear(), date.getMonth(), 1), new Date(date.getFullYear(), date.getMonth() + 1, 0)]
    }
    const days = visibleDays(mode, date)
    return [days[0], days[days.length - 1]]
}

/** The date `n` months, weeks or days on; a month lands on its first day. */
export function shiftDate(mode: CalendarMode, date: Date, n: number): Date {
    if (mode === "month") return new Date(date.getFullYear(), date.getMonth() + n, 1)
    return addDays(date, mode === "week" ? n * 7 : n)
}

export function periodLabel(mode: CalendarMode, date: Date, language: string): string {
    if (mode === "month") return new Intl.DateTimeFormat(language, { year: "numeric", month: "long" }).format(date)
    if (mode === "day") return new Intl.DateTimeFormat(language, { year: "numeric", month: "long", day: "numeric", weekday: "short" }).format(date)
    // Typed from ES2021 on, but in every browser the app supports.
    const format = new Intl.DateTimeFormat(language, { year: "numeric", month: "short", day: "numeric" }) as
        Intl.DateTimeFormat & { formatRange: (from: Date, to: Date) => string }
    return format.formatRange(...periodOf(mode, date))
}
