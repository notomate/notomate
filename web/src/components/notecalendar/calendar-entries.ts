import type { SearchNote } from "@/api/search"
import { cn } from "@/lib/utils"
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

export const dotClass = (entry: CalendarEntry) => cn(
    "shrink-0 w-1.5 h-1.5 lg:w-2 lg:h-2 rounded-full",
    entry.byNoteDate ? "bg-neutral-400 dark:bg-neutral-500" : "bg-blue-500 dark:bg-blue-400",
)
