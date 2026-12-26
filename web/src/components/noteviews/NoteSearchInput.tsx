import { Search, Trash2 } from "lucide-react"
import { useTranslation } from "react-i18next"

interface NoteSearchInputProps {
    value: string
    onChange: (value: string) => void
    placeholder?: string
    /** Floating over a map: gives the box a shadow. */
    floating?: boolean
    className?: string
}

/** Keyword box with a clear button, for the calendar and map views. */
const NoteSearchInput = ({ value, onChange, placeholder, floating, className = "" }: NoteSearchInputProps) => {
    const { t } = useTranslation()
    return (
        <div className={`relative ${className}`}>
            <Search size={16} className="absolute start-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
            {/* 16px on phones: iOS zooms the page into smaller inputs on focus. */}
            <input
                type="text"
                value={value}
                onChange={(e) => onChange(e.target.value)}
                placeholder={placeholder ?? t("placeholder.search")}
                className={`w-full ps-9 ${value ? "pe-9" : "pe-3"} py-2.5 text-base leading-5 lg:text-sm text-ellipsis rounded-lg text-gray-900 dark:text-gray-100 placeholder:text-gray-400 dark:placeholder:text-neutral-400 outline-none border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 ${floating ? "shadow-md" : ""}`}
            />
            {value && (
                <button
                    onClick={() => onChange("")}
                    title={t("common.clear")}
                    className="absolute end-2 top-1/2 -translate-y-1/2 p-1 rounded-md text-red-500 dark:text-red-400 hover:bg-neutral-100 dark:hover:bg-neutral-800"
                >
                    <Trash2 size={14} />
                </button>
            )}
        </div>
    )
}

export default NoteSearchInput
