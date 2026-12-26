import { useMemo } from "react"
import { useQuery } from "@tanstack/react-query"
import { LoaderCircle } from "lucide-react"
import { useTranslation } from "react-i18next"
import { getViewObjects } from "@/api/view"
import Calendar from "@/components/calendar/Calendar"
import { useCalendarPeriod } from "@/components/calendar/use-calendar-period"
import { dayKey, isWithin, lastDay, parseDay } from "@/lib/event-times"
import CalendarSlotsList from "./CalendarSlotsList"
import { slotEntries, toSlots, type CalendarSlot } from "./calendar-slot"

interface CalendarEmbedProps {
    viewId: string
    workspaceId: string
    /** Makes the slots clickable. */
    onSlotClick?: (slotId: string) => void
}

/** This month when it has slots, otherwise the month of the next one, or of the last. */
const startDate = (slots: CalendarSlot[]) => {
    const now = new Date()
    const monthStart = dayKey(new Date(now.getFullYear(), now.getMonth(), 1))
    const slot = slots.find((s) => lastDay(s.data) >= monthStart) ?? slots[slots.length - 1]
    const first = slot && parseDay(slot.data.date)
    return !first || isWithin(slot.data, monthStart, dayKey(new Date(now.getFullYear(), now.getMonth() + 1, 0))) ? now : first
}

const EmbeddedCalendar = ({ slots, onSlotClick }: { slots: CalendarSlot[]; onSlotClick?: (slotId: string) => void }) => {
    const { t } = useTranslation()
    const { mode, date, selectedDay, setSelectedDay, changeDate, changeMode, title } =
        useCalendarPeriod({ embedded: true, initialDate: startDate(slots) })
    const entries = useMemo(() => slotEntries(slots), [slots])
    const picked = selectedDay ? slots.filter((s) => isWithin(s.data, selectedDay, selectedDay)) : []

    return (
        <>
            <Calendar
                embedded
                mode={mode}
                onModeChange={changeMode}
                date={date}
                onDateChange={changeDate}
                entries={entries}
                selectedDay={selectedDay}
                onSelectDay={setSelectedDay}
                onEventClick={onSlotClick}
            />
            {selectedDay && (
                <div className="border-t border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900">
                    <div className="px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-200">{title}</div>
                    {picked.length > 0
                        ? <CalendarSlotsList slots={picked} onSlotClick={onSlotClick} />
                        : <div className="px-4 pb-4 text-sm text-muted-foreground">{t("views.noSlotsFound")}</div>}
                </div>
            )}
        </>
    )
}

/** A calendar view inside a note: its calendar, and a picked day's slots below it. */
const CalendarEmbed = ({ viewId, workspaceId, onSlotClick }: CalendarEmbedProps) => {
    // Same cache as the view's own page.
    const { data, isLoading } = useQuery({
        queryKey: ["view-objects", workspaceId, viewId],
        queryFn: () => getViewObjects(workspaceId, viewId),
        enabled: !!workspaceId && !!viewId,
        retry: false,
    })
    const slots = useMemo(() => toSlots(data ?? []), [data])

    if (isLoading) {
        return (
            <div className="flex items-center justify-center h-80 bg-white dark:bg-neutral-900">
                <LoaderCircle size={20} className="text-muted-foreground animate-spin" />
            </div>
        )
    }
    return <EmbeddedCalendar slots={slots} onSlotClick={onSlotClick} />
}

export default CalendarEmbed
