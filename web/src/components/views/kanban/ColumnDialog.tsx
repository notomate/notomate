import { useState } from "react"
import { useTranslation } from "react-i18next"
import { Ban, Check } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Modal } from "@/components/ui/modal"
import { cn } from "@/lib/utils"
import { COLUMN_COLORS, type KanbanColumn } from "./board"

interface Props {
    /** The column to edit; a new one without it. */
    column?: KanbanColumn
    saving: boolean
    onSave: (name: string, color: string | undefined) => void
    onClose: () => void
}

const swatchClass = "w-8 h-8 rounded-full flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"

const ColumnDialog = ({ column, saving, onSave, onClose }: Props) => {
    const { t } = useTranslation()
    const [name, setName] = useState(column?.name ?? "")
    const [color, setColor] = useState(column?.color)
    const isCustom = !!color && !COLUMN_COLORS.includes(color)

    return (
        <Modal
            open
            onOpenChange={(open) => { if (!open) onClose() }}
            title={column ? t("views.editColumn") : t("views.newColumn")}
            className="max-w-[420px]"
            showClose
        >
            <form
                onSubmit={(e) => {
                    e.preventDefault()
                    if (name.trim() && !saving) onSave(name.trim(), color)
                }}
            >
                <label className="block text-sm font-medium mb-1.5" htmlFor="kanban-column-name">{t("views.columnName")}</label>
                <Input id="kanban-column-name" autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder={t("views.enterName")} />

                <div className="text-sm font-medium mt-4 mb-1.5">{t("views.color")}</div>
                <div className="flex flex-wrap items-center gap-2">
                    <button
                        type="button"
                        title={t("views.noColor")}
                        aria-label={t("views.noColor")}
                        aria-pressed={!color}
                        onClick={() => setColor(undefined)}
                        className={cn(swatchClass, "border border-neutral-300 dark:border-neutral-600 text-muted-foreground", !color && "ring-2 ring-primary")}
                    >
                        <Ban size={16} />
                    </button>
                    {COLUMN_COLORS.map((c) => (
                        <button
                            key={c}
                            type="button"
                            aria-label={c}
                            aria-pressed={color === c}
                            onClick={() => setColor(c)}
                            className={cn(swatchClass, "text-white")}
                            style={{ backgroundColor: c }}
                        >
                            {color === c && <Check size={16} />}
                        </button>
                    ))}
                    <input
                        type="color"
                        value={color ?? "#3b82f6"}
                        onChange={(e) => setColor(e.target.value)}
                        title={t("whiteboard.customColor")}
                        aria-label={t("whiteboard.customColor")}
                        className={cn("w-10 h-8 p-0.5 rounded-md border border-neutral-300 dark:border-neutral-600 bg-transparent cursor-pointer", isCustom && "ring-2 ring-primary")}
                    />
                </div>

                <div className="mt-6 flex justify-end gap-2">
                    <Button type="button" variant="outline" onClick={onClose}>{t("common.cancel")}</Button>
                    <Button type="submit" disabled={saving || !name.trim()}>
                        {saving ? t("common.saving") : column ? t("common.save") : t("common.create")}
                    </Button>
                </div>
            </form>
        </Modal>
    )
}

export default ColumnDialog
