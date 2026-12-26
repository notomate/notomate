import { useId, useState } from "react"
import { Tag } from "lucide-react"
import { useTranslation } from "react-i18next"
import type { TagCount } from "@/api/search"
import { TagChip } from "./FilterChip"

interface TagFilterInputProps {
    tags: string[]
    onChange: (tags: string[]) => void
    /** Offered while typing; any other tag can be entered too. */
    suggestions: TagCount[]
}

const sameTag = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()

/** The filter panel's tag control: the picked tags, and a box that adds more. */
const TagFilterInput = ({ tags, onChange, suggestions }: TagFilterInputProps) => {
    const { t } = useTranslation()
    const [input, setInput] = useState("")
    const listId = useId()

    const add = (raw: string) => {
        const tag = raw.trim().replace(/^#+/, "").trim()
        setInput("")
        if (!tag || tags.some((s) => sameTag(s, tag))) return
        onChange([...tags, tag])
    }

    return (
        <div className="flex flex-wrap items-center gap-1.5">
            {tags.map((tag) => <TagChip key={tag} tag={tag} onRemove={() => onChange(tags.filter((s) => s !== tag))} />)}
            <label className="inline-flex flex-1 min-w-[8rem] items-center gap-1.5 px-2 py-1.5 rounded-md border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-sm text-gray-700 dark:text-gray-200">
                <Tag size={14} className="shrink-0 text-muted-foreground" />
                <input
                    type="text"
                    list={listId}
                    value={input}
                    onChange={(e) => {
                        const value = e.target.value
                        // Picking a datalist option sets the whole tag at once.
                        if (suggestions.some((s) => s.tag === value)) add(value)
                        else setInput(value)
                    }}
                    onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === ",") {
                            e.preventDefault()
                            add(input)
                        } else if (e.key === "Backspace" && !input && tags.length) {
                            onChange(tags.slice(0, -1))
                        }
                    }}
                    onBlur={() => input && add(input)}
                    placeholder={t("common.addTag")}
                    aria-label={t("common.tagFilter")}
                    className="w-full min-w-0 bg-transparent outline-none placeholder:text-gray-400 dark:placeholder:text-neutral-400"
                />
                <datalist id={listId}>
                    {suggestions
                        .filter((s) => !tags.some((tag) => sameTag(tag, s.tag)))
                        .map((s) => (
                            <option key={s.tag} value={s.tag} label={`${s.tag} (${s.count})`} />
                        ))}
                </datalist>
            </label>
        </div>
    )
}

export default TagFilterInput
