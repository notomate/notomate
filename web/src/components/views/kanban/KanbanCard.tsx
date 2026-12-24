import { useSortable } from "@dnd-kit/sortable"
import { CSS } from "@dnd-kit/utilities"
import { X } from "lucide-react"
import { useTranslation } from "react-i18next"
import { cn } from "@/lib/utils"
import type { KanbanCardData } from "@/types/view"

const faceClass = "block w-full p-3 text-left text-sm whitespace-pre-wrap [overflow-wrap:anywhere] bg-white dark:bg-neutral-700 rounded-md shadow-sm border border-neutral-200 dark:border-neutral-600"

export const CardFace = ({ card, className }: { card: KanbanCardData; className?: string }) => (
    <div className={cn(faceClass, className)}>{card.title}</div>
)

interface Props {
    card: KanbanCardData
    onEdit: () => void
    onDelete: () => void
}

/** A card to drag, or to click and edit. */
export const SortableCard = ({ card, onEdit, onDelete }: Props) => {
    const { t } = useTranslation()
    const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: card.id })
    return (
        <div
            ref={setNodeRef}
            data-card={card.id}
            style={{ transform: CSS.Translate.toString(transform), transition }}
            className={cn("group relative", isDragging && "opacity-30")}
        >
            <button
                ref={setActivatorNodeRef}
                type="button"
                {...attributes}
                {...listeners}
                onClick={onEdit}
                className={cn(faceClass, "pr-7 cursor-grab select-none touch-manipulation [-webkit-touch-callout:none] hover:border-neutral-300 dark:hover:border-neutral-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary")}
            >
                {card.title}
            </button>
            {/* Without a mouse to hover, a card is deleted from its editor. */}
            <button
                type="button"
                onClick={onDelete}
                title={t("actions.delete")}
                aria-label={t("actions.delete")}
                className="absolute top-2 right-1.5 p-1 rounded text-muted-foreground hover:text-red-500 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity [@media(hover:none)]:hidden"
            >
                <X size={14} />
            </button>
        </div>
    )
}
