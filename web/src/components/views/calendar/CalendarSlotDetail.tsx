import { useMemo, useState } from "react"
import { useLocation, useNavigate, useParams, useOutletContext } from "react-router-dom"
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { ArrowLeft, Clock, Edit2 } from "lucide-react"
import { getViewObject, updateViewObject } from "@/api/view"
import EventTimeFields from "@/components/calendar/EventTimeFields"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { cleanTimes, formatEventTimes, isComplete, type EventTimes } from "@/lib/event-times"
import { useToastStore } from "@/stores/toast"
import type { CalendarSlotData, View } from "@/types/view"
import { parseSlot } from "./calendar-slot"

interface CalendarSlotDetailContext {
    view: View
    workspaceId: string
    viewId: string
}

interface Draft {
    name: string
    times: EventTimes
    color: string
}

const CalendarSlotDetail = () => {
    const { t, i18n } = useTranslation()
    const navigate = useNavigate()
    const { state } = useLocation()
    const queryClient = useQueryClient()
    const { addToast } = useToastStore()
    const { slotId } = useParams<{ slotId: string }>()
    const { workspaceId, viewId, view } = useOutletContext<CalendarSlotDetailContext>()
    /** What is being edited; null while only showing the slot. */
    const [draft, setDraft] = useState<Draft | null>(null)

    const { data: slot, isLoading } = useQuery({
        queryKey: ['view-object', workspaceId, viewId, slotId],
        queryFn: () => getViewObject(workspaceId, viewId!, slotId!),
        enabled: !!workspaceId && !!viewId && !!slotId,
    })

    const updateMutation = useMutation({
        mutationFn: (data: { name?: string; data?: string }) =>
            updateViewObject(workspaceId, viewId!, slotId!, data),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['view-object', workspaceId, viewId, slotId] })
            queryClient.invalidateQueries({ queryKey: ['view-objects', workspaceId, viewId] })
            setDraft(null)
        },
        onError: () => {
            addToast({ title: t('views.objectUpdatedError'), type: 'error' })
        },
    })

    const slotData = useMemo(() => (slot?.data ? parseSlot(slot.data) : null), [slot])

    const handleBack = () => {
        navigate(`/workspaces/${workspaceId}/calendar/${viewId}`, { state })
    }

    const handleEdit = () => {
        setDraft({ name: slot?.name ?? '', times: cleanTimes(slotData ?? { date: '' }), color: slotData?.color ?? '' })
    }

    const handleSave = () => {
        if (!draft) return
        const data: CalendarSlotData = { ...cleanTimes(draft.times), ...(draft.color && { color: draft.color }) }
        updateMutation.mutate({ name: draft.name.trim(), data: JSON.stringify(data) })
    }

    if (isLoading) {
        return (
            <div className="h-full flex items-center justify-center">
                <div className="text-muted-foreground">{t('common.loading')}</div>
            </div>
        )
    }

    if (!slot) {
        return (
            <div className="h-full flex flex-col items-center justify-center">
                <div className="text-muted-foreground mb-4">{t('views.objectNotFound')}</div>
                <button
                    onClick={handleBack}
                    className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
                >
                    {t('common.back')}
                </button>
            </div>
        )
    }

    return (
        <div className="max-lg:p-4">
            <button
                onClick={handleBack}
                className="max-w-full flex items-center gap-2 text-sm text-muted-foreground hover:text-gray-900 dark:hover:text-gray-200 mb-3"
            >
                <ArrowLeft size={16} className="shrink-0 rtl:rotate-180" />
                <span className="truncate">{view.name}</span>
            </button>

            {!draft ? (
                <div className="flex items-start gap-2 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 p-4">
                    <div className="flex-1 min-w-0 space-y-2">
                        <h2 className="text-lg font-semibold break-words">{slot.name}</h2>
                        {slotData && (
                            <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground tabular-nums">
                                <Clock size={14} className="shrink-0" />
                                {formatEventTimes(slotData, i18n.language)}
                                {cleanTimes(slotData).is_all_day && (
                                    <span className="px-2 py-0.5 bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 text-xs rounded">
                                        {t('views.allDay')}
                                    </span>
                                )}
                            </div>
                        )}
                        {slotData?.color && (
                            <div className="flex items-center gap-2 text-sm text-muted-foreground">
                                <div
                                    className="w-4 h-4 rounded border border-gray-300 dark:border-neutral-500"
                                    style={{ backgroundColor: slotData.color }}
                                />
                                <span>{slotData.color}</span>
                            </div>
                        )}
                    </div>
                    <button
                        onClick={handleEdit}
                        className="p-2 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-lg"
                        title={t('actions.edit')}
                        aria-label={t('actions.edit')}
                    >
                        <Edit2 size={18} />
                    </button>
                </div>
            ) : (
                <div className="space-y-4">
                    <h2 className="text-lg font-semibold">{t('actions.edit')}</h2>
                    <label className="block">
                        <span className="block text-sm font-medium mb-1">{t('views.slotName')}</span>
                        <Input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} className="rounded-lg" />
                    </label>
                    <EventTimeFields value={draft.times} onChange={(times) => setDraft({ ...draft, times })} />
                    <div>
                        <label className="block text-sm font-medium mb-2">
                            {t('views.color') || 'Color'} ({t('common.optional') || 'Optional'})
                        </label>
                        <div className="flex gap-2">
                            <input
                                type="color"
                                value={draft.color || '#3B82F6'}
                                onChange={(e) => setDraft({ ...draft, color: e.target.value })}
                                className="shrink-0 w-14 h-10 rounded-lg border dark:border-neutral-600 cursor-pointer"
                            />
                            <input
                                type="text"
                                value={draft.color}
                                onChange={(e) => setDraft({ ...draft, color: e.target.value })}
                                placeholder="#3B82F6"
                                className="flex-1 min-w-0 h-10 px-3 text-sm rounded-lg border dark:border-neutral-600 bg-white dark:bg-neutral-800"
                            />
                            {draft.color && (
                                <button
                                    type="button"
                                    onClick={() => setDraft({ ...draft, color: '' })}
                                    className="shrink-0 h-10 px-3 text-sm border dark:border-neutral-600 rounded-lg hover:bg-neutral-100 dark:hover:bg-neutral-800"
                                >
                                    {t('common.clear') || 'Clear'}
                                </button>
                            )}
                        </div>
                    </div>
                    <div className="flex justify-end gap-2">
                        <Button variant="outline" onClick={() => setDraft(null)} disabled={updateMutation.isPending}>
                            {t('common.cancel')}
                        </Button>
                        <Button onClick={handleSave} disabled={updateMutation.isPending || !draft.name.trim() || !isComplete(draft.times)}>
                            {t('common.save')}
                        </Button>
                    </div>
                </div>
            )}
        </div>
    )
}

export default CalendarSlotDetail
