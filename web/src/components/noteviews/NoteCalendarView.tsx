import { ComponentProps, useMemo, useState } from "react"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import type { NoteData, NoteListFilterParams } from "@/api/note"
import type { SearchNotesResult } from "@/api/search"
import NoteCalendar from "@/components/notecalendar/NoteCalendar"
import { createdDay, dayKey, parseCalendarMode, periodLabel, periodOf, visibleDays, type CalendarMode } from "@/components/notecalendar/calendar-grid"
import NoteList from "@/components/notecard/NoteList"
import NoteListSkeleton from "@/components/notecard/NoteListSkeleton"
import { VIEW_PAGE_SIZE } from "./note-views"

/** Remembers whether notes are also shown on their creation dates. */
const NOTE_DATES_KEY = "notomate:calendar-note-dates"
/** Remembers the last mode: month, week or day. */
const MODE_KEY = "notomate:calendar-mode"

/** The visible days, as a filter on the notes' calendar blocks or on their creation dates. */
export type CalendarRange = Pick<NoteListFilterParams, "eventFrom" | "eventTo" | "dateField" | "from" | "to">

interface NoteCalendarViewProps {
    /** Identifies the search; the visible range is appended. */
    queryKey: unknown[]
    fetchNotes: (range: CalendarRange) => Promise<SearchNotesResult>
    enabled?: boolean
    getLinkTo: (note: NoteData) => string
    /** Passed to the note list beside the calendar. */
    listProps?: Omit<ComponentProps<typeof NoteList>, "notes" | "getLinkTo">
}

const readStored = (key: string) => {
    try {
        return localStorage.getItem(key)
    } catch {
        return null
    }
}

const store = (key: string, value: string) => {
    try {
        localStorage.setItem(key, value)
    } catch {
        // Storage is unavailable; the choice lasts until the view closes.
    }
}

/** Notes on a month, week or day calendar by their calendar blocks and, if switched on, creation dates, with that period's or a picked day's notes beside it. */
const NoteCalendarView = ({ queryKey, fetchNotes, enabled = true, getLinkTo, listProps }: NoteCalendarViewProps) => {
    const { t, i18n } = useTranslation()
    const [mode, setMode] = useState<CalendarMode>(() => parseCalendarMode(readStored(MODE_KEY)))
    const [date, setDate] = useState(() => new Date())
    const [selectedDay, setSelectedDay] = useState<string | null>(null)

    // Every day on screen, so a month's leading and trailing days show their notes too.
    const { range, createdRange } = useMemo(() => {
        const days = visibleDays(mode, date)
        const last = days[days.length - 1]
        const end = new Date(last.getFullYear(), last.getMonth(), last.getDate() + 1)
        return {
            range: { eventFrom: dayKey(days[0]), eventTo: dayKey(last) },
            createdRange: { dateField: "created", from: days[0].toISOString(), to: end.toISOString() },
        }
    }, [mode, date])

    const [showNoteDates, setShowNoteDates] = useState(() => readStored(NOTE_DATES_KEY) === "true")
    const changeShowNoteDates = (show: boolean) => {
        setShowNoteDates(show)
        store(NOTE_DATES_KEY, String(show))
    }
    const changeDate = (d: Date) => {
        setDate(d)
        setSelectedDay(null)
    }
    // Opens the week or day of the picked day.
    const changeMode = (m: CalendarMode) => {
        if (m === mode) return
        setMode(m)
        store(MODE_KEY, m)
        if (selectedDay) changeDate(new Date(`${selectedDay}T00:00`))
    }

    const events = useQuery({
        queryKey: [...queryKey, range],
        queryFn: () => fetchNotes(range),
        enabled,
        placeholderData: keepPreviousData,
        refetchOnWindowFocus: false,
    })
    // A second search, as the API requires every filter to match.
    const created = useQuery({
        queryKey: [...queryKey, createdRange],
        queryFn: () => fetchNotes(createdRange),
        enabled: enabled && showNoteDates,
        placeholderData: keepPreviousData,
        refetchOnWindowFocus: false,
    })
    const results = showNoteDates ? [events, created] : [events]
    const isLoading = results.some((r) => r.isLoading)
    const isFetching = results.some((r) => r.isFetching)
    const capped = results.some((r) => (r.data?.notes.length ?? 0) >= VIEW_PAGE_SIZE)
    const pending = Math.max(...results.map((r) => r.data?.pending ?? 0))

    const eventNotes = events.data?.notes
    const createdNotes = showNoteDates ? created.data?.notes : undefined
    const notes = useMemo(() => {
        if (!createdNotes) return eventNotes ?? []
        const byId = new Map([...(eventNotes ?? []), ...createdNotes].map((n) => [n.id, n]))
        // Newest first, the order each search returns.
        return [...byId.values()].sort((a, b) => Date.parse(b.created_at ?? "") - Date.parse(a.created_at ?? ""))
    }, [eventNotes, createdNotes])

    // With a day picked, only its notes; otherwise every note dated in the month, week or day itself.
    const listed = useMemo(() => {
        const [from, to] = selectedDay ? [selectedDay, selectedDay] : periodOf(mode, date).map(dayKey)
        const inPeriod = (day: string) => day >= from && day <= to
        return notes.filter((n) => n.events?.some((e) => inPeriod(e.date)) || (showNoteDates && inPeriod(createdDay(n))))
    }, [notes, showNoteDates, selectedDay, mode, date])

    const listTitle = selectedDay
        ? new Intl.DateTimeFormat(i18n.language, { dateStyle: "full" }).format(new Date(`${selectedDay}T00:00`))
        : periodLabel(mode, date, i18n.language)

    return (
        <>
            {pending > 0 && (
                <div className="mb-2 text-xs text-muted-foreground">{t("common.indexingNotice", { count: pending })}</div>
            )}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_18rem] xl:grid-cols-[minmax(0,1fr)_24rem]">
                <NoteCalendar
                    mode={mode}
                    onModeChange={changeMode}
                    date={date}
                    onDateChange={changeDate}
                    notes={notes}
                    showNoteDates={showNoteDates}
                    onShowNoteDatesChange={changeShowNoteDates}
                    selectedDay={selectedDay}
                    onSelectDay={setSelectedDay}
                    getLinkTo={getLinkTo}
                    loading={isFetching}
                />
                {/* Beside the calendar the list is as tall as it and scrolls on its own;
                    absolute, so a long list doesn't stretch the row. */}
                <section className="-mx-4 lg:mx-0 lg:relative">
                    <div className="lg:absolute lg:inset-0 lg:-mx-4 lg:flex lg:flex-col">
                        <div className="shrink-0 px-4 pb-2 flex items-center gap-2 text-sm text-gray-700 dark:text-gray-200">
                            <span className="font-medium">{listTitle}</span>
                            {selectedDay && (
                                <button
                                    type="button"
                                    onClick={() => setSelectedDay(null)}
                                    className="text-xs text-blue-600 dark:text-blue-400 hover:underline"
                                >
                                    {t(mode === "week" ? "noteViews.showWholeWeek" : "noteViews.showWholeMonth")}
                                </button>
                            )}
                        </div>
                        {capped && (
                            <div className="shrink-0 px-4 pb-2 text-xs text-muted-foreground">{t("noteViews.capped", { count: VIEW_PAGE_SIZE })}</div>
                        )}
                        {/* Keyed so another period or day starts from the top. */}
                        <div key={selectedDay ?? `${mode}-${range.eventFrom}`} className="lg:flex-1 lg:min-h-0 lg:overflow-y-auto">
                            {isLoading ? (
                                <NoteListSkeleton count={3} />
                            ) : listed.length === 0 ? (
                                <div className="text-center text-muted-foreground py-10 text-sm">{t(showNoteDates ? "noteViews.noNotes" : "noteViews.noEvents")}</div>
                            ) : (
                                <NoteList notes={listed} getLinkTo={getLinkTo} {...listProps} />
                            )}
                        </div>
                    </div>
                </section>
            </div>
        </>
    )
}

export default NoteCalendarView
