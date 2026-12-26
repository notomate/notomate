import { useTranslation } from "react-i18next"
import { Trash2, MoreVertical } from "lucide-react"
import * as DropdownMenu from "@radix-ui/react-dropdown-menu"
import { formatEventTimes } from "@/lib/event-times"
import type { CalendarSlot } from "./calendar-slot"

interface CalendarSlotsListProps {
    slots: CalendarSlot[]
    /** Makes the slots clickable. */
    onSlotClick?: (slotId: string) => void
    /** Adds a menu to delete a slot. */
    onDelete?: (slotId: string) => void
    isDeleting?: boolean
}

/** The slots beside or below a calendar, each with its time. */
const CalendarSlotsList = ({ slots, onSlotClick, onDelete, isDeleting }: CalendarSlotsListProps) => {
    const { t, i18n } = useTranslation()

    return (
        <ul className="px-4 pb-4 space-y-2">
            {slots.map(({ object, data }) => (
                <li key={object.id} className="flex items-start rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 has-[button:enabled]:hover:bg-neutral-50 dark:has-[button:enabled]:hover:bg-neutral-800 transition-colors">
                    <button type="button" disabled={!onSlotClick} onClick={() => onSlotClick?.(object.id)} className="flex-1 min-w-0 p-3 flex gap-2.5 text-start">
                        <span className="shrink-0 mt-1.5 w-2.5 h-2.5 rounded-full bg-blue-500" style={data.color ? { backgroundColor: data.color } : undefined} />
                        <span className="min-w-0">
                            <span className="block text-sm font-medium truncate">{object.name}</span>
                            <span className="block text-xs text-muted-foreground tabular-nums">{formatEventTimes(data, i18n.language)}</span>
                        </span>
                    </button>
                    {onDelete && <DropdownMenu.Root>
                        <DropdownMenu.Trigger asChild>
                            <button type="button" aria-label={object.name} className="m-2 p-1.5 rounded text-muted-foreground hover:bg-neutral-100 dark:hover:bg-neutral-700">
                                <MoreVertical size={16} />
                            </button>
                        </DropdownMenu.Trigger>
                        <DropdownMenu.Portal>
                            <DropdownMenu.Content
                                align="end"
                                className="min-w-[160px] bg-white dark:bg-neutral-800 rounded-lg shadow-lg border border-neutral-200 dark:border-neutral-700 p-1 z-popover"
                                sideOffset={5}
                            >
                                <DropdownMenu.Item
                                    className="flex items-center gap-2 px-3 py-2 text-sm rounded cursor-pointer outline-none text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20"
                                    onSelect={() => onDelete(object.id)}
                                    disabled={isDeleting}
                                >
                                    <Trash2 size={14} />
                                    {t("actions.delete")}
                                </DropdownMenu.Item>
                            </DropdownMenu.Content>
                        </DropdownMenu.Portal>
                    </DropdownMenu.Root>}
                </li>
            ))}
        </ul>
    )
}

export default CalendarSlotsList
