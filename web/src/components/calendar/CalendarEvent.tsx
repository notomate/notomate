import { useTranslation } from "react-i18next"
import { cn } from "@/lib/utils"
import { formatEventTimes } from "@/lib/event-times"
import { eventClass, eventStyle, type CalendarEntry } from "./calendar-entries"

interface CalendarEventProps {
    entry: CalendarEntry
    /** Makes the event a button. */
    onClick?: (id: string) => void
    selected?: boolean
    /** Shown below the title, in a block that fills its box; one line with the title without it. */
    time?: string
}

/** An event on the calendar: one line in a month's day or the all-day row, a block among the hours. */
const CalendarEvent = ({ entry, onClick, selected, time }: CalendarEventProps) => {
    const { i18n } = useTranslation()
    const { times, title, color } = entry
    const when = formatEventTimes(times, i18n.language)
    const props = {
        title: `${title}\n${when}`,
        style: eventStyle(color),
        className: cn(eventClass(color), time ? "h-full w-full flex flex-col overflow-clip py-0.5" : "truncate", selected && "ring-2 ring-inset ring-neutral-400 dark:ring-neutral-500"),
    }
    const content = time ? (
        // Kept below the grid's header, so a long event shows its title wherever it is scrolled to.
        <span className="sticky top-[calc(var(--grid-header)+2px)] w-full min-w-0">
            <span className="block truncate font-medium">{title}</span>
            <span className="block truncate opacity-80 tabular-nums">{time}</span>
        </span>
    ) : title
    if (!onClick) return <span {...props}>{content}</span>
    return (
        <button
            type="button"
            aria-current={selected || undefined}
            onClick={(e) => { e.stopPropagation(); onClick(entry.id) }}
            {...props}
            className={cn(props.className, "hover:brightness-95 dark:hover:brightness-125")}
        >
            {content}
        </button>
    )
}

export default CalendarEvent
