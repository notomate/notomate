import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ViewType } from '@/types/view'
import { Modal } from '@/components/ui/modal'
import { Button } from '@/components/ui/button'
import EventTimeFields from '@/components/calendar/EventTimeFields'
import { cleanTimes, isComplete, type EventTimes } from '@/lib/event-times'

interface CreateViewObjectModalProps {
    open: boolean
    onOpenChange: (open: boolean) => void
    viewType: ViewType
    name: string
    setName: (value: string) => void
    data: string
    setData: (value: string) => void
    onSubmit: () => void
    isSubmitting?: boolean
    /** The day a new calendar slot starts with, YYYY-MM-DD. */
    defaultDate?: string
    /** If true, renders the form inline (no dialog overlay) */
    inline?: boolean
}

const CreateViewObjectModal = ({
    open,
    onOpenChange,
    viewType,
    name,
    setName,
    data: _data,
    setData,
    onSubmit,
    isSubmitting = false,
    defaultDate = '',
    inline = false,
}: CreateViewObjectModalProps) => {
    const { t } = useTranslation()

    // Parse / build structured data for each view type
    const [times, setTimes] = useState<EventTimes>({ date: defaultDate, is_all_day: true })
    const [mapLat, setMapLat] = useState('')
    const [mapLng, setMapLng] = useState('')

    // Sync structured fields into the `data` JSON string
    useEffect(() => {
        if (viewType === 'calendar') {
            setData(JSON.stringify(cleanTimes(times)))
        } else if (viewType === 'map') {
            const lat = parseFloat(mapLat)
            const lng = parseFloat(mapLng)
            if (!isNaN(lat) && !isNaN(lng)) {
                setData(JSON.stringify({ lat, lng }))
            }
        }
    }, [viewType, times, mapLat, mapLng])

    const isValid = () => {
        if (!name.trim()) return false
        if (viewType === 'calendar' && !isComplete(times)) return false
        if (viewType === 'map' && (isNaN(parseFloat(mapLat)) || isNaN(parseFloat(mapLng)))) return false
        return true
    }

    const form = (
        <div className="space-y-4">
            <div>
                <label className="block text-sm font-medium mb-1">{t('common.name')}</label>
                <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={t('views.enterName', 'Enter name')}
                    className="w-full px-3 py-2 border dark:border-neutral-600 rounded-lg bg-white dark:bg-neutral-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
            </div>

            {viewType === 'calendar' && <EventTimeFields value={times} onChange={setTimes} />}

            {viewType === 'map' && (
                <div className="grid grid-cols-2 gap-3">
                    <div>
                        <label className="block text-sm font-medium mb-1">{t('views.latitude', 'Latitude')}</label>
                        <input type="number" step="any" value={mapLat} onChange={(e) => setMapLat(e.target.value)}
                            placeholder="25.0330"
                            className="w-full px-3 py-2 border dark:border-neutral-600 rounded-lg bg-white dark:bg-neutral-800" />
                    </div>
                    <div>
                        <label className="block text-sm font-medium mb-1">{t('views.longitude', 'Longitude')}</label>
                        <input type="number" step="any" value={mapLng} onChange={(e) => setMapLng(e.target.value)}
                            placeholder="121.5654"
                            className="w-full px-3 py-2 border dark:border-neutral-600 rounded-lg bg-white dark:bg-neutral-800" />
                    </div>
                </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
                <Button
                    variant="outline"
                    onClick={() => onOpenChange(false)}
                    disabled={isSubmitting}
                >
                    {t('common.cancel', 'Cancel')}
                </Button>
                <Button
                    onClick={onSubmit}
                    disabled={isSubmitting || !isValid()}
                >
                    {isSubmitting ? t('common.saving', 'Saving...') : t('common.create', 'Create')}
                </Button>
            </div>
        </div>
    )

    if (inline) {
        return open ? <div>{form}</div> : null
    }

    return (
        <Modal
            open={open}
            onOpenChange={onOpenChange}
            title={t('views.createObject', 'Create')}
            className="max-w-[480px]"
            showClose
        >
            {form}
        </Modal>
    )
}

export default CreateViewObjectModal
