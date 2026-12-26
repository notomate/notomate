import { useTranslation } from "react-i18next"
import { CalendarDays, Clock, ListTodo, Star } from "lucide-react"
import FilterChip from "@/components/notefilter/FilterChip"
import { BLOCK_KINDS, DEFAULT_NOTE_FILTERS, type NoteFilters } from "@/components/notefilter/note-filters"

/** The active filters of the panel as chips that clear them one by one. */
const HomeFilterChips = ({ filters, onChange }: { filters: NoteFilters; onChange: (patch: Partial<NoteFilters>) => void }) => {
    const { t, i18n } = useTranslation()
    const d = DEFAULT_NOTE_FILTERS
    const removeLabel = t("common.clear")

    const day = (s: string) => s ? new Intl.DateTimeFormat(i18n.language, { dateStyle: "medium" }).format(new Date(`${s}T00:00`)) : "…"
    const range = (from: string, to: string) => from === to ? day(from) : `${day(from)} – ${day(to)}`

    const { datePreset, dateField, customFrom, customTo, eventFrom, eventTo, tasks, minRating } = filters
    const dateLabel = datePreset === "custom" && (customFrom || customTo) ? range(customFrom, customTo) : t(`noteFilter.preset.${datePreset}`)

    return (
        <>
            {datePreset !== "any" && (
                <FilterChip
                    icon={Clock}
                    label={dateField === "updated" ? `${t("noteFilter.dateUpdated")}: ${dateLabel}` : dateLabel}
                    removeLabel={removeLabel}
                    onRemove={() => onChange({ datePreset: d.datePreset, dateField: d.dateField, customFrom: "", customTo: "" })}
                />
            )}
            {(eventFrom || eventTo) && (
                <FilterChip
                    icon={CalendarDays}
                    label={`${t("noteFilter.eventDate")}: ${range(eventFrom, eventTo)}`}
                    removeLabel={removeLabel}
                    onRemove={() => onChange({ eventFrom: "", eventTo: "" })}
                />
            )}
            {BLOCK_KINDS.filter((k) => filters.blockKinds.includes(k.id)).map(({ id, icon }) => (
                <FilterChip
                    key={id}
                    icon={icon}
                    label={t(`noteFilter.block.${id}`)}
                    removeLabel={removeLabel}
                    onRemove={() => onChange({ blockKinds: filters.blockKinds.filter((k) => k !== id) })}
                />
            ))}
            {tasks !== "any" && (
                <FilterChip
                    icon={ListTodo}
                    label={`${t("noteFilter.tasks")}: ${t(tasks === "open" ? "noteFilter.tasksOpen" : "noteFilter.tasksDone")}`}
                    removeLabel={removeLabel}
                    onRemove={() => onChange({ tasks: d.tasks })}
                />
            )}
            {minRating > 0 && (
                <FilterChip
                    icon={Star}
                    label={t("noteFilter.ratingAtLeast", { count: minRating })}
                    removeLabel={removeLabel}
                    onRemove={() => onChange({ minRating: d.minRating })}
                />
            )}
        </>
    )
}

export default HomeFilterChips
