import type { CSSProperties } from "react"
import { cn } from "@/lib/utils"
import type { CalendarEntry } from "./calendar-entries"

interface CalendarNoteDotProps {
    entry: CalendarEntry
    title: string
    /** Picks the note, or lets go of it. */
    onToggle?: (id: string, day: string) => void
    selected?: boolean
    /** Places the button, which is larger than its dot so that it is easier to hit. */
    className?: string
    style?: CSSProperties
}

/** A note on its creation date. */
const CalendarNoteDot = ({ entry, title, onToggle, selected = false, className, style }: CalendarNoteDotProps) => (
    <button
        type="button"
        title={title}
        aria-label={title}
        aria-pressed={selected}
        // The day it is on is clickable too.
        onClick={(e) => { e.stopPropagation(); onToggle?.(entry.id, entry.times.date) }}
        className={cn("group", className)}
        style={style}
    >
        <span className={cn(
            "block shrink-0 w-1.5 h-1.5 lg:w-2 lg:h-2 rounded-full",
            selected
                ? "bg-blue-600 dark:bg-blue-400 ring-2 ring-neutral-300 dark:ring-neutral-600"
                : "bg-neutral-400 dark:bg-neutral-300 group-hover:bg-blue-500 dark:group-hover:bg-blue-400",
        )} />
    </button>
)

export default CalendarNoteDot
