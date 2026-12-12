import { X, type LucideIcon } from "lucide-react"
import { useTranslation } from "react-i18next"

/** An active filter, with a button that removes it. */
const FilterChip = ({ icon: Icon, label, removeLabel, onRemove }: { icon?: LucideIcon; label: string; removeLabel: string; onRemove: () => void }) => (
    <span className="inline-flex items-center gap-1 max-w-full pl-2 pr-1 py-1 rounded-full text-xs bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300">
        {Icon && <Icon size={12} className="shrink-0" />}
        <span className="truncate">{label}</span>
        <button
            type="button"
            onClick={onRemove}
            title={removeLabel}
            aria-label={removeLabel}
            className="shrink-0 rounded-full p-0.5 hover:bg-blue-200 dark:hover:bg-blue-800"
        >
            <X size={12} />
        </button>
    </span>
)

export const TagChip = ({ tag, onRemove }: { tag: string; onRemove: () => void }) => {
    const { t } = useTranslation()
    return <FilterChip label={`#${tag}`} removeLabel={t("common.removeTag", { tag })} onRemove={onRemove} />
}

export default FilterChip
