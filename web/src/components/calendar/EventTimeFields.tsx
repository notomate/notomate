import { KeyboardEvent, ReactNode } from "react"
import { useTranslation } from "react-i18next"
import { Input } from "@/components/ui/input"
import { DAY_MINUTES, endsBeforeStart, isTimed, type EventTimes } from "@/lib/event-times"

interface EventTimeFieldsProps {
    value: EventTimes
    onChange: (value: EventTimes) => void
    onKeyDown?: (e: KeyboardEvent) => void
}

const hourAfter = (time: string) => {
    const [h, m] = time.split(":").map(Number)
    const end = Math.min(h * 60 + m + 60, DAY_MINUTES - 1)
    return `${String(Math.floor(end / 60)).padStart(2, "0")}:${String(end % 60).padStart(2, "0")}`
}

const Field = ({ label, children }: { label: ReactNode; children: ReactNode }) => (
    <label className="block min-w-0 flex-1 basis-32">
        <span className="block mb-1 text-xs font-medium text-muted-foreground">{label}</span>
        {children}
    </label>
)

/** The first and last day of an event, and its times unless it lasts all day. */
const EventTimeFields = ({ value, onChange, onKeyDown }: EventTimeFieldsProps) => {
    const { t } = useTranslation()
    const allDay = value.is_all_day ?? !isTimed(value)
    const optional = <span className="font-normal"> ({t("common.optional")})</span>

    const setDate = (date: string) => {
        // A last day before the new first day no longer applies.
        const keepEnd = value.end_date && value.end_date > date
        onChange({ ...value, date, end_date: keepEnd ? value.end_date : undefined })
    }
    const setAllDay = (is_all_day: boolean) => onChange({
        ...value,
        is_all_day,
        ...(!is_all_day && !value.start_time && { start_time: "09:00", end_time: "10:00" }),
    })
    const setStart = (start_time: string) => {
        const next = { ...value, start_time }
        onChange(start_time && endsBeforeStart(next) ? { ...next, end_time: hourAfter(start_time) } : next)
    }

    return (
        <div className="space-y-3" onKeyDown={onKeyDown}>
            <div className="flex flex-wrap gap-3">
                <Field label={t("views.startDate")}>
                    <Input type="date" value={value.date} onChange={(e) => setDate(e.target.value)} className="min-w-0 rounded-lg" />
                </Field>
                <Field label={<>{t("views.endDate")}{optional}</>}>
                    <Input
                        type="date"
                        value={value.end_date ?? ""}
                        min={value.date || undefined}
                        onChange={(e) => onChange({ ...value, end_date: e.target.value || undefined })}
                        className="min-w-0 rounded-lg"
                    />
                </Field>
            </div>
            <label className="inline-flex items-center gap-2 cursor-pointer text-sm">
                <input
                    type="checkbox"
                    checked={allDay}
                    onChange={(e) => setAllDay(e.target.checked)}
                    className="w-4 h-4 rounded border-gray-300"
                />
                {t("views.allDay")}
            </label>
            {!allDay && (
                <div className="flex flex-wrap gap-3">
                    <Field label={t("views.startTime")}>
                        <Input type="time" value={value.start_time ?? ""} onChange={(e) => setStart(e.target.value)} className="min-w-0 rounded-lg" />
                    </Field>
                    <Field label={<>{t("views.endTime")}{optional}</>}>
                        <Input
                            type="time"
                            value={value.end_time ?? ""}
                            onChange={(e) => onChange({ ...value, end_time: e.target.value || undefined })}
                            className="min-w-0 rounded-lg"
                        />
                    </Field>
                </div>
            )}
            {value.date && endsBeforeStart(value) && (
                <p role="alert" className="text-xs text-red-600 dark:text-red-400">{t("views.endBeforeStart")}</p>
            )}
        </div>
    )
}

export default EventTimeFields
