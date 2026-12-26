/** When a calendar event takes place, in the author's wall clock time (no time zone). */
export interface EventTimes {
    /** The first day, YYYY-MM-DD. */
    date: string
    /** The last day, YYYY-MM-DD; a single day without it. */
    end_date?: string
    /** HH:MM; the event lasts all day without it. */
    start_time?: string
    /** HH:MM on the last day. */
    end_time?: string
    is_all_day?: boolean
}

export const DAY_MINUTES = 24 * 60
/** How long an event without an end time is shown. */
const DEFAULT_MINUTES = 60

/** Local midnight of a YYYY-MM-DD day. */
export const parseDay = (day: string) => new Date(`${day}T00:00`)

/** Local YYYY-MM-DD for a date. */
export const dayKey = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`

const minutesOf = (time: string) => {
    const [hours, minutes] = time.split(":").map(Number)
    return hours * 60 + (minutes || 0)
}

export const isTimed = (ev: EventTimes): ev is EventTimes & { start_time: string } => !ev.is_all_day && !!ev.start_time

const spansDays = (ev: EventTimes): ev is EventTimes & { end_date: string } => !!ev.end_date && ev.end_date > ev.date

/** The last day the event takes place on: one ending at midnight is over the day before. */
export function lastDay(ev: EventTimes): string {
    if (!spansDays(ev)) return ev.date
    if (!isTimed(ev) || ev.end_time !== "00:00") return ev.end_date
    const d = parseDay(ev.end_date)
    return dayKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1))
}

/** Whether the event takes place on any day from `from` to `to`, inclusive. */
export const isWithin = (ev: EventTimes, from: string, to: string) => ev.date <= to && lastDay(ev) >= from

/** The minutes of `day` the event takes up; null when that is the whole day. */
export function minutesOn(ev: EventTimes, day: string): { start: number; end: number } | null {
    if (!isTimed(ev)) return null
    const start = minutesOf(ev.start_time)
    if (!spansDays(ev)) {
        const end = ev.end_time ? minutesOf(ev.end_time) : 0
        return { start, end: Math.min(end > start ? end : start + DEFAULT_MINUTES, DAY_MINUTES) }
    }
    if (day === ev.date) return { start, end: DAY_MINUTES }
    if (day === ev.end_date && ev.end_time) return { start: 0, end: minutesOf(ev.end_time) }
    return null
}

/** The event's days and times in the UI language, such as "2026/7/15 09:30 – 10:30". */
export function formatEventTimes(ev: EventTimes, language: string): string {
    const timed = isTimed(ev)
    const from = new Date(`${ev.date}T${timed ? ev.start_time.padStart(5, "0") : "00:00"}`)
    const to = new Date(`${spansDays(ev) ? ev.end_date : ev.date}T${timed ? (ev.end_time || ev.start_time).padStart(5, "0") : "00:00"}`)
    if (Number.isNaN(from.getTime())) return ""
    // Typed from ES2021 on, but in every browser the app supports.
    const format = new Intl.DateTimeFormat(language, {
        year: "numeric", month: "numeric", day: "numeric",
        ...(timed && { hour: "2-digit", minute: "2-digit", hourCycle: "h23" }),
    }) as Intl.DateTimeFormat & { formatRange: (from: Date, to: Date) => string }
    return to > from ? format.formatRange(from, to) : format.format(from)
}

/** Whether the end is set before the start, or at the same time. */
export const endsBeforeStart = (ev: EventTimes) => {
    if (ev.end_date && ev.end_date < ev.date) return true
    return isTimed(ev) && !spansDays(ev) && !!ev.end_time && ev.end_time <= ev.start_time
}

/** Whether the event has a day, a start time unless it lasts all day, and an end after its start. */
export const isComplete = (ev: EventTimes) =>
    !!ev.date && (ev.is_all_day !== false || !!ev.start_time) && !endsBeforeStart(ev)

/** Without the fields that don't apply, ready to store. */
export function cleanTimes(ev: EventTimes): EventTimes {
    const timed = isTimed(ev)
    return {
        date: ev.date,
        ...(spansDays(ev) && { end_date: ev.end_date }),
        ...(timed && { start_time: ev.start_time }),
        ...(timed && ev.end_time && { end_time: ev.end_time }),
        is_all_day: !timed,
    }
}

/** A calendar block's times, from its attributes. */
export const timesFromAttrs = (attrs: Record<string, unknown> | undefined): EventTimes => {
    const text = (key: string) => (typeof attrs?.[key] === "string" ? attrs[key] : "") as string
    return {
        date: text("date"),
        end_date: text("endDate") || undefined,
        start_time: text("startTime") || undefined,
        end_time: text("endTime") || undefined,
    }
}

/** The attributes a calendar block stores its times in; null when unset. */
export const timesToAttrs = (ev: EventTimes) => {
    const times = ev.date ? cleanTimes(ev) : undefined
    return {
        date: times?.date ?? null,
        endDate: times?.end_date ?? null,
        startTime: times?.start_time ?? null,
        endTime: times?.end_time ?? null,
    }
}
