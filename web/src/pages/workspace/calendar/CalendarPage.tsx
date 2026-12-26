import useDocumentTitle from "@/hooks/use-document-title"
import { useMemo, useState } from "react"
import { useParams, useNavigate, Outlet } from "react-router-dom"
import { useMutation, useQuery } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { Plus, X } from "lucide-react"
import { getView, getViewObjects, createViewObject, deleteViewObject } from "@/api/view"
import { useToastStore } from "@/stores/toast"
import CalendarWithList from "@/components/calendar/CalendarWithList"
import { useCalendarPeriod } from "@/components/calendar/use-calendar-period"
import CalendarSlotsList, { type CalendarSlot } from "@/components/views/calendar/CalendarSlotsList"
import { parseSlot } from "@/components/views/calendar/calendar-slot"
import CreateViewObjectModal from "@/components/views/CreateViewObjectModal"
import ViewHeader from "@/components/views/common/ViewHeader"
import NoteSearchInput from "@/components/noteviews/NoteSearchInput"
import { BottomSheet } from "@/components/ui/bottom-sheet"
import useCurrentWorkspaceId from "@/hooks/use-currentworkspace-id"
import { useIsLg } from "@/hooks/use-media-query"
import { dayKey, isWithin, parseDay } from "@/lib/event-times"

/** A calendar view: the same calendar as the note lists', with this view's slots on it. */
const CalendarPage = () => {
    const { t } = useTranslation()
    const navigate = useNavigate()
    const isLg = useIsLg()
    const { calendarId, slotId } = useParams<{ calendarId: string; slotId?: string }>()
    const currentWorkspaceId = useCurrentWorkspaceId()
    const { addToast } = useToastStore()
    const period = useCalendarPeriod()
    const { mode, date, selectedDay, changeDate, days, from, to } = period
    const [search, setSearch] = useState("")
    const [isCreating, setIsCreating] = useState(false)
    const [newObjectName, setNewObjectName] = useState("")
    const [newObjectData, setNewObjectData] = useState("")

    const { data: view, isLoading: isViewLoading } = useQuery({
        queryKey: ['view', currentWorkspaceId, calendarId],
        queryFn: () => getView(currentWorkspaceId, calendarId!),
        enabled: !!currentWorkspaceId && !!calendarId,
    })
    useDocumentTitle(view?.name)

    const { data: viewObjects, refetch: refetchViewObjects, isFetching } = useQuery({
        queryKey: ['view-objects', currentWorkspaceId, calendarId],
        queryFn: () => getViewObjects(currentWorkspaceId, calendarId!),
        enabled: !!currentWorkspaceId && !!calendarId,
    })

    // In the order they start.
    const slots = useMemo(() => (viewObjects ?? [])
        .flatMap((object): CalendarSlot[] => {
            const data = parseSlot(object.data)
            return data ? [{ object, data }] : []
        })
        .sort((a, b) => `${a.data.date} ${a.data.start_time ?? ""}`.localeCompare(`${b.data.date} ${b.data.start_time ?? ""}`)),
    [viewObjects])
    const entries = useMemo(() => slots.map(({ object, data }) => (
        { id: object.id, title: object.name, times: data, color: data.color }
    )), [slots])

    // Turns to the opened slot when it isn't on screen, also after its date was changed.
    const opened = slots.find((s) => s.object.id === slotId)
    const openedKey = opened && `${opened.object.id} ${opened.object.data}`
    const [shownKey, setShownKey] = useState<string>()
    if (openedKey !== shownKey) {
        setShownKey(openedKey)
        if (opened && !isWithin(opened.data, dayKey(days[0]), dayKey(days[days.length - 1]))) changeDate(parseDay(opened.data.date))
    }

    // A search looks through every slot, not only the ones on screen.
    const term = search.trim().toLowerCase()
    const listed = slots.filter(({ object, data }) => (
        term ? object.name.toLowerCase().includes(term) : isWithin(data, from, to)
    ))

    const createMutation = useMutation({
        mutationFn: (data: { name: string; data: string }) =>
            createViewObject(currentWorkspaceId, calendarId!, {
                name: data.name,
                type: 'calendar_slot',
                data: data.data
            }),
        onSuccess: () => {
            refetchViewObjects()
            closeCreate()
        },
        onError: () => {
            addToast({ title: t('views.objectCreatedError'), type: 'error' })
        }
    })

    const deleteMutation = useMutation({
        mutationFn: (objectId: string) => deleteViewObject(currentWorkspaceId, calendarId!, objectId),
        onSuccess: () => {
            refetchViewObjects()
        },
        onError: () => {
            addToast({ title: t('views.objectDeletedError'), type: 'error' })
        }
    })

    const closeCreate = () => {
        setIsCreating(false)
        setNewObjectName("")
        setNewObjectData("")
    }

    const handleCreate = () => {
        if (newObjectName.trim()) {
            createMutation.mutate({ name: newObjectName.trim(), data: newObjectData })
        }
    }

    const handleDelete = (objectId: string) => {
        if (window.confirm(t('views.deleteObjectConfirm'))) {
            deleteMutation.mutate(objectId)
        }
    }

    const calendarPath = `/workspaces/${currentWorkspaceId}/calendar/${calendarId}`
    const openSlot = (id: string) => {
        closeCreate()
        navigate(`${calendarPath}/slot/${id}`)
    }
    const closeDetail = () => {
        closeCreate()
        if (slotId) navigate(calendarPath)
    }

    if (isViewLoading) {
        return <div className="flex justify-center items-center h-screen">{t('common.loading')}</div>
    }

    if (!view) {
        return <div className="flex justify-center items-center h-screen">{t('views.viewNotFound')}</div>
    }

    // In place of the list, or in a sheet over the page on small screens.
    const detail = slotId ? (
        <Outlet key={slotId} context={{ view, workspaceId: currentWorkspaceId, viewId: calendarId }} />
    ) : isCreating ? (
        <div className="max-lg:p-4">
            <div className="flex items-center justify-between mb-4">
                <h2 className="text-lg font-semibold">{t('views.createSlot')}</h2>
                <button
                    type="button"
                    onClick={closeCreate}
                    aria-label={t('common.close')}
                    className="p-1 hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded"
                >
                    <X size={20} />
                </button>
            </div>
            <CreateViewObjectModal
                open
                onOpenChange={(open) => { if (!open) closeCreate() }}
                viewType="calendar"
                name={newObjectName}
                setName={setNewObjectName}
                data={newObjectData}
                setData={setNewObjectData}
                defaultDate={selectedDay ?? dayKey(mode === "day" ? date : new Date())}
                onSubmit={handleCreate}
                isSubmitting={createMutation.isPending}
                inline
            />
        </div>
    ) : null

    return (
        <div className="h-full overflow-auto bg-neutral-50 dark:bg-neutral-950">
            <div className="w-full max-w-6xl mx-auto px-4 pb-8">
                <div className="-mx-4 [&>div]:bg-transparent">
                    <ViewHeader viewId={view.id} workspaceId={currentWorkspaceId} viewName={view.name} viewType="calendar" />
                </div>
                <CalendarWithList
                    period={period}
                    entries={entries}
                    loading={isFetching}
                    onEventClick={openSlot}
                    selectedEventId={slotId}
                    listActions={
                        <button
                            type="button"
                            onClick={() => setIsCreating(true)}
                            title={t('views.createSlot')}
                            aria-label={t('views.createSlot')}
                            className="p-1.5 rounded-md hover:bg-neutral-100 dark:hover:bg-neutral-800"
                        >
                            <Plus size={18} />
                        </button>
                    }
                    listHeader={<NoteSearchInput value={search} onChange={setSearch} placeholder={t('views.searchSlots')} />}
                    detail={isLg && detail}
                >
                    {listed.length === 0 ? (
                        <div className="text-center text-muted-foreground py-10 text-sm">
                            {t(slots.length === 0 ? 'views.noSlots' : 'views.noSlotsFound')}
                        </div>
                    ) : (
                        <CalendarSlotsList slots={listed} onSlotClick={openSlot} onDelete={handleDelete} isDeleting={deleteMutation.isPending} />
                    )}
                </CalendarWithList>
            </div>
            <BottomSheet open={!isLg && !!detail} onOpenChange={(open) => { if (!open) closeDetail() }}>
                {!isLg && detail}
            </BottomSheet>
        </div>
    )
}

export default CalendarPage
