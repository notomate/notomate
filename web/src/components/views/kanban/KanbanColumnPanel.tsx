import { useEffect, useRef, useState } from "react"
import { SortableContext, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable"
import { CSS } from "@dnd-kit/utilities"
import * as DropdownMenu from "@radix-ui/react-dropdown-menu"
import { ChevronLeft, ChevronRight, Edit2, MoreVertical, Plus, Trash2 } from "lucide-react"
import { useTranslation } from "react-i18next"
import { cn } from "@/lib/utils"
import type { KanbanCardData } from "@/types/view"
import type { KanbanColumn } from "./board"
import CardEditor from "./CardEditor"
import { CardFace, SortableCard } from "./KanbanCard"

const ColumnTitle = ({ column, count }: { column: KanbanColumn; count: number }) => (
    <>
        {column.color && <span className="shrink-0 w-3 h-3 rounded-full" style={{ backgroundColor: column.color }} />}
        <span className="min-w-0 truncate font-semibold" title={column.name}>{column.name}</span>
        <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{count}</span>
    </>
)

const titleClass = "flex items-center gap-2 h-11 px-3 text-left"

const panelClass = "shrink-0 w-72 flex flex-col rounded-lg bg-neutral-100 dark:bg-neutral-800"

const EmptyHint = () => {
    const { t } = useTranslation()
    return <div className="py-6 text-center text-sm text-muted-foreground">{t("views.kanbanEmpty")}</div>
}

export const ReadOnlyColumn = ({ column, className }: { column: KanbanColumn; className?: string }) => (
    <div className={cn(panelClass, className)}>
        <div className={cn(titleClass, "shrink-0")}><ColumnTitle column={column} count={column.cards.length} /></div>
        <div className="px-2 pb-2 space-y-2">
            {column.cards.map((card) => <CardFace key={card.id} card={card} />)}
            {column.cards.length === 0 && <EmptyHint />}
        </div>
    </div>
)

interface Props {
    column: KanbanColumn
    /** The cards to show, which differ from the column's own while one is dragged. */
    cards: KanbanCardData[]
    isDropTarget: boolean
    onAddCard: (title: string) => void
    onRenameCard: (cardId: string, title: string) => void
    onDeleteCard: (cardId: string) => void
    /** Missing for the first column. */
    onMoveLeft?: () => void
    /** Missing for the last column. */
    onMoveRight?: () => void
    onEdit: () => void
    onDelete: () => void
}

const iconButtonClass = "p-2 rounded-md text-icon hover:bg-icon-hover hover:text-foreground"
const menuItemClass = "flex items-center gap-2 px-3 py-2 text-sm rounded cursor-pointer outline-none data-[highlighted]:bg-neutral-100 dark:data-[highlighted]:bg-neutral-700"

const KanbanColumnPanel = ({ column, cards, isDropTarget, onAddCard, onRenameCard, onDeleteCard, onMoveLeft, onMoveRight, onEdit, onDelete }: Props) => {
    const { t } = useTranslation()
    const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } =
        useSortable({ id: column.id, data: { column: true } })
    const [adding, setAdding] = useState(false)
    const [editingCardId, setEditingCardId] = useState<string | null>(null)
    const listRef = useRef<HTMLDivElement>(null)

    // Keep the newest card in view while adding several.
    const addedRef = useRef(false)
    useEffect(() => {
        if (addedRef.current) listRef.current?.scrollTo({ top: listRef.current.scrollHeight })
        addedRef.current = false
    }, [cards.length])

    return (
        <div
            ref={setNodeRef}
            data-column={column.id}
            style={{ transform: CSS.Translate.toString(transform), transition }}
            className={cn(panelClass, "max-h-full snap-center", isDropTarget && "ring-2 ring-primary/50", isDragging && "opacity-30")}
        >
            <div className="flex items-center shrink-0 pr-1.5">
                {/* Drags the column; a click edits it. */}
                <button
                    ref={setActivatorNodeRef}
                    type="button"
                    {...attributes}
                    {...listeners}
                    onClick={onEdit}
                    className={cn(titleClass, "flex-1 min-w-0 rounded-lg cursor-grab select-none touch-manipulation [-webkit-touch-callout:none] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary")}
                >
                    <ColumnTitle column={column} count={cards.length} />
                </button>
                <button type="button" className={iconButtonClass} onClick={() => setAdding(true)} title={t("views.addItem")} aria-label={t("views.addItem")}>
                    <Plus size={16} />
                </button>
                <DropdownMenu.Root>
                    <DropdownMenu.Trigger asChild>
                        <button type="button" className={iconButtonClass} aria-label={t("views.editColumn")}>
                            <MoreVertical size={16} />
                        </button>
                    </DropdownMenu.Trigger>
                    <DropdownMenu.Portal>
                        <DropdownMenu.Content align="end" sideOffset={5} className="min-w-[160px] bg-white dark:bg-neutral-800 rounded-lg shadow-lg border border-neutral-200 dark:border-neutral-700 p-1 z-popover">
                            {onMoveLeft && (
                                <DropdownMenu.Item className={menuItemClass} onSelect={onMoveLeft}>
                                    <ChevronLeft size={14} />{t("actions.moveForward")}
                                </DropdownMenu.Item>
                            )}
                            {onMoveRight && (
                                <DropdownMenu.Item className={menuItemClass} onSelect={onMoveRight}>
                                    <ChevronRight size={14} />{t("actions.moveBackward")}
                                </DropdownMenu.Item>
                            )}
                            {(onMoveLeft || onMoveRight) && <DropdownMenu.Separator className="h-px bg-neutral-200 dark:bg-neutral-700 my-1" />}
                            <DropdownMenu.Item className={menuItemClass} onSelect={onEdit}>
                                <Edit2 size={14} />{t("actions.edit")}
                            </DropdownMenu.Item>
                            <DropdownMenu.Item className={cn(menuItemClass, "text-red-600 dark:text-red-400")} onSelect={onDelete}>
                                <Trash2 size={14} />{t("actions.delete")}
                            </DropdownMenu.Item>
                        </DropdownMenu.Content>
                    </DropdownMenu.Portal>
                </DropdownMenu.Root>
            </div>

            <SortableContext id={column.id} items={cards} strategy={verticalListSortingStrategy}>
                <div ref={listRef} className="flex-1 min-h-0 overflow-y-auto overscroll-y-contain px-2 pb-1 pt-0.5 space-y-2">
                    {cards.map((card) => editingCardId === card.id ? (
                        <CardEditor
                            key={card.id}
                            title={card.title}
                            submitLabel={t("common.save")}
                            saveOnBlur
                            onSubmit={(title) => {
                                if (title !== card.title) onRenameCard(card.id, title)
                                setEditingCardId(null)
                            }}
                            onClose={() => setEditingCardId(null)}
                            onDelete={() => { setEditingCardId(null); onDeleteCard(card.id) }}
                        />
                    ) : (
                        <SortableCard key={card.id} card={card} onEdit={() => setEditingCardId(card.id)} onDelete={() => onDeleteCard(card.id)} />
                    ))}
                    {cards.length === 0 && !adding && <EmptyHint />}
                </div>
            </SortableContext>

            <div className="shrink-0 p-2 pt-1">
                {adding ? (
                    <CardEditor
                        submitLabel={t("views.addItem")}
                        onSubmit={(title) => { addedRef.current = true; onAddCard(title) }}
                        onClose={() => setAdding(false)}
                    />
                ) : (
                    <button
                        type="button"
                        onClick={() => setAdding(true)}
                        className="w-full flex items-center gap-1.5 px-2 py-2 text-sm text-muted-foreground hover:text-foreground hover:bg-neutral-200 dark:hover:bg-neutral-700 rounded-md transition-colors"
                    >
                        <Plus size={14} />
                        {t("views.addItem")}
                    </button>
                )}
            </div>
        </div>
    )
}

export default KanbanColumnPanel
