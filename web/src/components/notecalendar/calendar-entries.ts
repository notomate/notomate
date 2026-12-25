import type { SearchNote } from "@/api/search"
import { createdDay } from "./calendar-grid"

export interface CalendarEntry {
    note: SearchNote
    title: string
    /** On its note's creation date rather than a calendar block's. */
    byNoteDate?: boolean
}

/** The notes' calendar blocks and, optionally, creation dates by day (YYYY-MM-DD). */
export function entriesByDay(notes: SearchNote[], showNoteDates: boolean, untitled: string) {
    const map = new Map<string, CalendarEntry[]>()
    const add = (day: string, entry: CalendarEntry) => {
        const list = map.get(day)
        if (list) list.push(entry)
        else map.set(day, [entry])
    }
    for (const note of notes) {
        for (const ev of note.events ?? []) add(ev.date, { note, title: ev.title || note.title || untitled })
    }
    // After the events, and not on a day the note already has one.
    if (showNoteDates) {
        for (const note of notes) {
            const day = createdDay(note)
            if (!note.events?.some((e) => e.date === day)) add(day, { note, title: note.title || untitled, byNoteDate: true })
        }
    }
    return map
}

/** A calendar block, shown by its title. */
export const eventClass = "block shrink-0 truncate rounded px-1 text-start text-[11px] leading-4 bg-blue-100 text-blue-800 dark:bg-blue-900/50 dark:text-blue-200"

/** A note on its creation date, shown as a dot. */
export const noteDotClass = "shrink-0 w-1.5 h-1.5 lg:w-2 lg:h-2 rounded-full bg-neutral-400 dark:bg-neutral-500"
