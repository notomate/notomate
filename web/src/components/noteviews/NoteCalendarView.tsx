import { ComponentProps, useMemo } from "react"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import type { NoteData, NoteListFilterParams } from "@/api/note"
import type { SearchNotesResult } from "@/api/search"
import CalendarWithList from "@/components/calendar/CalendarWithList"
import { noteEntries } from "@/components/calendar/calendar-entries"
import { createdDay } from "@/components/calendar/calendar-grid"
import { useCalendarPeriod } from "@/components/calendar/use-calendar-period"
import NoteList from "@/components/notecard/NoteList"
import NoteListSkeleton from "@/components/notecard/NoteListSkeleton"
import { dayKey, isWithin } from "@/lib/event-times"
import { VIEW_PAGE_SIZE } from "./note-views"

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

/** Notes on a month, week or day calendar by their calendar blocks and creation dates, with the notes of that period or a picked day, or a picked note, beside it. */
const NoteCalendarView = ({ queryKey, fetchNotes, enabled = true, getLinkTo, listProps }: NoteCalendarViewProps) => {
    const { t } = useTranslation()
    const period = useCalendarPeriod()
    const { days, from, to, selectedNoteId } = period

    // Every day on screen, so a month's leading and trailing days show their notes too.
    const { range, createdRange } = useMemo(() => {
        const last = days[days.length - 1]
        const end = new Date(last.getFullYear(), last.getMonth(), last.getDate() + 1)
        return {
            range: { eventFrom: dayKey(days[0]), eventTo: dayKey(last) },
            createdRange: { dateField: "created", from: days[0].toISOString(), to: end.toISOString() },
        }
    }, [days])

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
        enabled,
        placeholderData: keepPreviousData,
        refetchOnWindowFocus: false,
    })
    const results = [events, created]
    const isLoading = results.some((r) => r.isLoading)
    const isFetching = results.some((r) => r.isFetching)
    const capped = results.some((r) => (r.data?.notes.length ?? 0) >= VIEW_PAGE_SIZE)

    const eventNotes = events.data?.notes
    const createdNotes = created.data?.notes
    const notes = useMemo(() => {
        const byId = new Map([...(eventNotes ?? []), ...(createdNotes ?? [])].map((n) => [n.id, n]))
        // Newest first, the order each search returns.
        return [...byId.values()].sort((a, b) => Date.parse(b.created_at ?? "") - Date.parse(a.created_at ?? ""))
    }, [eventNotes, createdNotes])

    const entries = useMemo(() => noteEntries(notes, t("editor.titlePlaceholder")), [notes, t])

    // With a note picked, only that one; with a day picked, only its notes; otherwise every note dated in the month, week or day itself.
    const listed = useMemo(() => notes.filter((n) => {
        if (selectedNoteId) return n.id === selectedNoteId
        const created = createdDay(n)
        return n.events?.some((e) => isWithin(e, from, to)) || (created >= from && created <= to)
    }), [notes, from, to, selectedNoteId])

    return (
        <CalendarWithList
            period={period}
            entries={entries}
            loading={isFetching}
            listHeader={capped && <div className="text-xs text-muted-foreground">{t("noteViews.capped", { count: VIEW_PAGE_SIZE })}</div>}
        >
            {isLoading ? (
                <NoteListSkeleton count={3} />
            ) : listed.length === 0 ? (
                <div className="text-center text-muted-foreground py-10 text-sm">{t("noteViews.noNotes")}</div>
            ) : (
                <NoteList notes={listed} getLinkTo={getLinkTo} {...listProps} />
            )}
        </CalendarWithList>
    )
}

export default NoteCalendarView
