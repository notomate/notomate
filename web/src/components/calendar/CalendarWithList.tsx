import { ReactNode } from "react"
import { useTranslation } from "react-i18next"
import { dayKey } from "@/lib/event-times"
import Calendar from "./Calendar"
import type { CalendarEntry } from "./calendar-entries"
import type { CalendarMode } from "./calendar-grid"
import type { CalendarPeriod } from "./use-calendar-period"

const SHOW_ALL_LABEL: Record<CalendarMode, string> = {
    month: "noteViews.showWholeMonth",
    week: "noteViews.showWholeWeek",
    day: "noteViews.showWholeDay",
}

interface CalendarWithListProps {
    period: CalendarPeriod
    entries: CalendarEntry[]
    loading?: boolean
    onEventClick?: (id: string) => void
    selectedEventId?: string
    /** At the end of the list's title row. */
    listActions?: ReactNode
    /** Between the title and the list, staying in view. */
    listHeader?: ReactNode
    /** Takes the place of the list and its title. */
    detail?: ReactNode
    /** The list of the period, or of the picked day or note; it pads its own sides. */
    children: ReactNode
}

/** A calendar with the list of what is on it: beside it from `lg`, below it on smaller screens. */
const CalendarWithList = ({
    period, entries, loading, onEventClick, selectedEventId, listActions, listHeader, detail, children,
}: CalendarWithListProps) => {
    const { t } = useTranslation()
    const { mode, date, selectedDay, setSelectedDay, selectedNoteId, toggleNote, changeDate, changeMode, days, title } = period

    return (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_18rem] xl:grid-cols-[minmax(0,1fr)_24rem]">
            <Calendar
                mode={mode}
                onModeChange={changeMode}
                date={date}
                onDateChange={changeDate}
                entries={entries}
                selectedDay={selectedDay}
                onSelectDay={setSelectedDay}
                onEventClick={onEventClick}
                selectedEventId={selectedEventId}
                onToggleNote={toggleNote}
                selectedNoteId={selectedNoteId}
                loading={loading}
            />
            {/* Beside the calendar the list is as tall as it and scrolls on its own;
                absolute, so a long list doesn't stretch the row. */}
            <section className="-mx-4 lg:mx-0 lg:relative">
                <div className="lg:absolute lg:inset-0 lg:-mx-4 lg:flex lg:flex-col">
                    {detail ? <div className="px-4 lg:flex-1 lg:min-h-0 lg:overflow-y-auto">{detail}</div> : (
                        <>
                            <div className="shrink-0 px-4 pb-2 flex items-center gap-2 text-sm text-gray-700 dark:text-gray-200">
                                <span className="font-medium">{title}</span>
                                {(selectedDay || selectedNoteId) && (
                                    <button
                                        type="button"
                                        onClick={() => setSelectedDay(null)}
                                        className="text-xs text-blue-600 dark:text-blue-400 hover:underline"
                                    >
                                        {t(SHOW_ALL_LABEL[mode])}
                                    </button>
                                )}
                                {listActions && <div className="ms-auto">{listActions}</div>}
                            </div>
                            {listHeader && <div className="shrink-0 px-4 pb-2">{listHeader}</div>}
                            {/* Keyed so another period, day or note starts from the top. */}
                            <div key={selectedNoteId ?? selectedDay ?? `${mode}-${dayKey(days[0])}`} className="lg:flex-1 lg:min-h-0 lg:overflow-y-auto">
                                {children}
                            </div>
                        </>
                    )}
                </div>
            </section>
        </div>
    )
}

export default CalendarWithList
