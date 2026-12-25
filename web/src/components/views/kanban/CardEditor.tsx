import { useLayoutEffect, useRef, useState } from "react"
import { useTranslation } from "react-i18next"
import { Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"

interface Props {
    title?: string
    submitLabel: string
    onSubmit: (title: string) => void
    onClose: () => void
    /** Leaving the field saves the title, as when editing a card. */
    saveOnBlur?: boolean
    onDelete?: () => void
}

/** The text field for a card's title, for a new card as well as an existing one. */
const CardEditor = ({ title = "", submitLabel, onSubmit, onClose, saveOnBlur = false, onDelete }: Props) => {
    const { t } = useTranslation()
    const [text, setText] = useState(title)
    const ref = useRef<HTMLTextAreaElement>(null)

    useLayoutEffect(() => {
        const el = ref.current
        if (!el) return
        el.style.height = "auto"
        el.style.height = `${el.scrollHeight}px`
    }, [text])

    useLayoutEffect(() => {
        const el = ref.current
        el?.focus()
        el?.setSelectionRange(el.value.length, el.value.length)
    }, [])

    const submit = () => {
        const trimmed = text.trim()
        if (!trimmed) return onClose()
        onSubmit(trimmed)
        setText("")
    }

    return (
        <div className="bg-white dark:bg-neutral-700 rounded-md p-2.5 shadow-sm border border-primary">
            <textarea
                ref={ref}
                value={text}
                rows={2}
                onChange={(e) => setText(e.target.value)}
                onBlur={() => { if (saveOnBlur) submit() }}
                onKeyDown={(e) => {
                    // Enter and Escape belong to the input method while it is composing.
                    if (e.nativeEvent.isComposing || e.keyCode === 229) return
                    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); submit() }
                    if (e.key === "Escape") onClose()
                }}
                placeholder={t("views.itemTitle")}
                // iOS zooms the page into a field with smaller text.
                className="block w-full max-h-60 text-base sm:text-sm resize-none bg-transparent outline-none placeholder-neutral-400"
            />
            {/* Pressing a button must not take the focus, which would save the text first. */}
            <div className="flex items-center gap-1.5 mt-2" onMouseDown={(e) => e.preventDefault()}>
                <Button size="sm" disabled={!text.trim()} onClick={submit}>{submitLabel}</Button>
                <Button size="sm" variant="outline" onClick={onClose}>{t("common.cancel")}</Button>
                {onDelete && (
                    <button
                        type="button"
                        onClick={onDelete}
                        title={t("actions.delete")}
                        aria-label={t("actions.delete")}
                        className="ml-auto p-2 rounded-md text-muted-foreground hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20"
                    >
                        <Trash2 size={16} />
                    </button>
                )}
            </div>
        </div>
    )
}

export default CardEditor
