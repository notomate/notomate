import type { CSSProperties } from "react"
import type { SearchNote } from "@/api/search"
import { dayKey, isWithin, minutesOn, type EventTimes } from "@/lib/event-times"
import { createdDay } from "./calendar-grid"

export interface CalendarEntry {
    id: string
    title: string
    times: EventTimes
    color?: string
    /** When a note was created: shown as a dot at that time, not as an event. */
    createdAt?: Date
}

/** The notes' calendar blocks, and their creation dates on days they have no block. */
export function noteEntries(notes: SearchNote[], untitled: string): CalendarEntry[] {
    const events = notes.flatMap((note) => (note.events ?? []).map((ev, i) => (
        { id: `${note.id}-${i}`, title: ev.title || note.title || untitled, times: ev }
    )))
    const created = notes.flatMap((note) => {
        const day = createdDay(note)
        if (note.events?.some((ev) => isWithin(ev, day, day))) return []
        return [{ id: note.id!, title: note.title || untitled, times: { date: day }, createdAt: new Date(note.created_at ?? "") }]
    })
    return [...events, ...created]
}

/** The entries of each day (YYYY-MM-DD): events in the order they start, all-day ones first, then notes. */
export function entriesByDay(entries: CalendarEntry[], days: Date[]) {
    const startOn = (e: CalendarEntry, day: string) => (e.createdAt ? Infinity : minutesOn(e.times, day)?.start ?? -1)
    return new Map(days.map((d) => {
        const day = dayKey(d)
        const list = entries
            .filter((e) => isWithin(e.times, day, day))
            .map((entry) => ({ entry, start: startOn(entry, day) }))
            // Not a subtraction: Infinity - Infinity is NaN.
            .sort((a, b) => (a.start === b.start ? 0 : a.start < b.start ? -1 : 1))
        return [day, list.map((e) => e.entry)]
    }))
}

/** An event's box. */
export const eventClass = (color?: string) =>
    `block shrink-0 rounded px-1 text-start text-[11px] leading-4 ${color ? "text-gray-800 dark:text-gray-100" : "bg-blue-100 text-blue-800 dark:bg-blue-900/50 dark:text-blue-200"}`

/** An event's own color, light enough for text on it in both themes. */
export const eventStyle = (color?: string): CSSProperties | undefined =>
    color ? { backgroundColor: `color-mix(in srgb, ${color} 25%, transparent)`, borderInlineStart: `3px solid ${color}` } : undefined

/** A note on its creation date, shown as a dot. */
export const noteDotClass = "shrink-0 w-1.5 h-1.5 lg:w-2 lg:h-2 rounded-full bg-neutral-400 dark:bg-neutral-300"
