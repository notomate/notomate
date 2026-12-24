import { useMemo, useState } from "react"
import { useTranslation } from "react-i18next"
import {
    closestCenter,
    CollisionDetection,
    DndContext,
    DragEndEvent,
    DragOverEvent,
    DragOverlay,
    KeyboardCoordinateGetter,
    KeyboardSensor,
    MeasuringStrategy,
    MouseSensor,
    pointerWithin,
    TouchSensor,
    useSensor,
    useSensors,
} from "@dnd-kit/core"
import { arrayMove, horizontalListSortingStrategy, SortableContext, sortableKeyboardCoordinates } from "@dnd-kit/sortable"
import { Plus } from "lucide-react"
import Loader from "@/components/loader/Loader"
import LoadError from "@/components/loaderror/LoadError"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { addCard, editColumn, moveCard, newCardId, removeCard, renameCard, type KanbanLayout } from "./board"
import ColumnDialog from "./ColumnDialog"
import { CardFace } from "./KanbanCard"
import KanbanColumnPanel, { ReadOnlyColumn } from "./KanbanColumnPanel"
import { useKanban } from "./use-kanban"

interface Props {
    workspaceId: string
    viewId: string
    readOnly?: boolean
}

const columnOf = (layout: KanbanLayout, id: string) =>
    id in layout ? id : Object.keys(layout).find((columnId) => layout[columnId].includes(id))

/**
 * For a column, the closest one. For a card, the column under the pointer, or the nearest one,
 * then its card closest to the dragged one. A card dragged with the keyboard has no pointer and
 * takes whatever is closest.
 */
const detectCollision: CollisionDetection = (args) => {
    const columns = { ...args, droppableContainers: args.droppableContainers.filter((c) => c.data.current?.column === true) }
    if (args.active.data.current?.column) return closestCenter(columns)
    if (!args.pointerCoordinates) return closestCenter(args)
    const column = pointerWithin(columns)[0] ?? closestCenter(columns)[0]
    if (!column) return []
    const cards = args.droppableContainers.filter((c) => c.data.current?.sortable?.containerId === column.id)
    return cards.length > 0 ? closestCenter({ ...args, droppableContainers: cards }) : [column]
}

/** Moves a column one place per arrow key, and a card to the next card or column that way. */
const keyboardCoordinates: KeyboardCoordinateGetter = (event, args) => {
    const { active, droppableRects, over } = args.context
    if (!active?.data.current?.column) return sortableKeyboardCoordinates(event, args)
    const step = event.code === "ArrowRight" ? 1 : event.code === "ArrowLeft" ? -1 : 0
    if (step === 0) return
    event.preventDefault()
    const ids: string[] = active.data.current.sortable.items
    const target = droppableRects.get(ids[ids.indexOf(String(over?.id ?? active.id)) + step])
    return target && { x: target.left, y: target.top }
}

/** A board of columns with cards. Read-only, it is as tall as its longest column. */
const KanbanViewComponent = ({ workspaceId, viewId, readOnly = false }: Props) => {
    const { t } = useTranslation()
    const { columns, isLoading, isError, refetch, changeBoard, orderColumns, addColumn, removeColumn } = useKanban(workspaceId, viewId)

    const cardsById = useMemo(() => new Map(columns.flatMap((column) => column.cards).map((card) => [card.id, card])), [columns])
    const savedLayout = useMemo<KanbanLayout>(
        () => Object.fromEntries(columns.map((column) => [column.id, column.cards.map((card) => card.id)])),
        [columns],
    )
    // While something is dragged: where every card would be if it were dropped now.
    const [dragLayout, setDragLayout] = useState<KanbanLayout | null>(null)
    const [activeId, setActiveId] = useState<string | null>(null)
    const layout = dragLayout ?? savedLayout

    const [columnDialog, setColumnDialog] = useState<{ columnId?: string } | null>(null)

    const sensors = useSensors(
        useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
        // A short press first, so a swipe still scrolls the board.
        useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }),
        // Enter edits, so only Space picks it up.
        useSensor(KeyboardSensor, {
            coordinateGetter: keyboardCoordinates,
            keyboardCodes: { start: ["Space"], cancel: ["Escape"], end: ["Space", "Enter"] },
        }),
    )

    if (isLoading) return <Loader />
    if (isError) return <LoadError onRetry={refetch} />

    if (readOnly) {
        return (
            <div className="overflow-x-auto bg-white dark:bg-neutral-900">
                <div className="flex items-start gap-3 w-max min-w-full p-3">
                    {columns.map((column) => <ReadOnlyColumn key={column.id} column={column} />)}
                    {columns.length === 0 && (
                        <div className="w-full py-6 text-center text-sm text-muted-foreground">{t("views.noColumns")}</div>
                    )}
                </div>
            </div>
        )
    }

    const endDrag = () => {
        setActiveId(null)
        setDragLayout(null)
    }

    const moveColumn = (from: number, to: number) => orderColumns(arrayMove(columns.map((column) => column.id), from, to))

    const handleDragOver = ({ active, over }: DragOverEvent) => {
        if (!over || !dragLayout || active.data.current?.column) return
        const id = String(active.id)
        const overId = String(over.id)
        const from = columnOf(dragLayout, id)
        const to = columnOf(dragLayout, overId)
        if (!from || !to || from === to) return
        const target = [...dragLayout[to]]
        const at = target.indexOf(overId)
        target.splice(at === -1 ? target.length : at, 0, id)
        setDragLayout({ ...dragLayout, [from]: dragLayout[from].filter((c) => c !== id), [to]: target })
    }

    const handleDragEnd = ({ active, over }: DragEndEvent) => {
        if (active.data.current?.column) {
            const from = columns.findIndex((column) => column.id === active.id)
            const to = columns.findIndex((column) => column.id === over?.id)
            if (from !== -1 && to !== -1 && from !== to) moveColumn(from, to)
            return endDrag()
        }
        const id = String(active.id)
        const columnId = over && dragLayout ? columnOf(dragLayout, id) : undefined
        if (over && dragLayout && columnId) {
            const ids = dragLayout[columnId]
            const overIndex = ids.indexOf(String(over.id))
            const next = overIndex === -1 ? ids : arrayMove(ids, ids.indexOf(id), overIndex)
            const saved = savedLayout[columnId]
            const unchanged = next.length === saved?.length && next.every((c, i) => c === saved[i])
            if (!unchanged) changeBoard(moveCard(id, columnId, next[next.indexOf(id) + 1]))
        }
        endDrag()
    }

    const editedColumn = columnDialog?.columnId ? columns.find((column) => column.id === columnDialog.columnId) : undefined

    const saveColumn = (name: string, color: string | undefined) => {
        if (!editedColumn) return addColumn.mutate({ name, color }, { onSuccess: () => setColumnDialog(null) })
        changeBoard(editColumn(editedColumn.id, name, color))
        setColumnDialog(null)
    }

    const titleOf = (id: string | number) => cardsById.get(String(id))?.title ?? columnNameOf(id)
    const columnNameOf = (id: string | number | undefined) => {
        const columnId = id === undefined ? undefined : columnOf(layout, String(id))
        return columns.find((column) => column.id === columnId)?.name ?? ""
    }
    const activeCard = activeId ? cardsById.get(activeId) : undefined
    const activeColumn = columns.find((column) => column.id === activeId)
    const activeColumnId = activeCard && activeId && dragLayout ? columnOf(dragLayout, activeId) : undefined

    return (
        // On phones a swipe stops at a column. Not during a drag, where it would fight the automatic scrolling.
        <div className={cn("h-full overflow-x-auto bg-white dark:bg-neutral-900", !activeId && "snap-x snap-mandatory sm:snap-none")}>
            <DndContext
                sensors={sensors}
                collisionDetection={detectCollision}
                // Columns grow and shrink as cards move between them.
                measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
                accessibility={{
                    screenReaderInstructions: { draggable: t("tierList.dragInstructions") },
                    announcements: {
                        onDragStart: ({ active }) => titleOf(active.id),
                        onDragOver: ({ active, over }) => `${titleOf(active.id)}: ${columnNameOf(over?.id)}`,
                        onDragEnd: ({ active, over }) => `${titleOf(active.id)}: ${columnNameOf(over?.id)}`,
                        onDragCancel: ({ active }) => titleOf(active.id),
                    },
                }}
                onDragStart={({ active }) => {
                    setActiveId(String(active.id))
                    setDragLayout(savedLayout)
                }}
                onDragOver={handleDragOver}
                onDragEnd={handleDragEnd}
                onDragCancel={endDrag}
            >
                <div className="flex gap-3 h-full w-max min-w-full p-3 sm:p-4">
                    <SortableContext items={columns} strategy={horizontalListSortingStrategy}>
                        {columns.map((column, index) => (
                            <KanbanColumnPanel
                                key={column.id}
                                column={column}
                                cards={(layout[column.id] ?? []).flatMap((id) => cardsById.get(id) ?? [])}
                                isDropTarget={column.id === activeColumnId}
                                onAddCard={(title) => changeBoard(addCard(column.id, { id: newCardId(), title }))}
                                onRenameCard={(cardId, title) => changeBoard(renameCard(cardId, title))}
                                onDeleteCard={(cardId) => changeBoard(removeCard(cardId))}
                                onMoveLeft={index > 0 ? () => moveColumn(index, index - 1) : undefined}
                                onMoveRight={index < columns.length - 1 ? () => moveColumn(index, index + 1) : undefined}
                                onEdit={() => setColumnDialog({ columnId: column.id })}
                                onDelete={() => { if (window.confirm(t("views.deleteColumnConfirm"))) removeColumn.mutate(column.id) }}
                            />
                        ))}
                    </SortableContext>

                    {columns.length > 0 ? (
                        <button
                            type="button"
                            onClick={() => setColumnDialog({})}
                            className="shrink-0 self-start w-72 h-11 flex items-center gap-1.5 px-3 rounded-lg border border-dashed border-neutral-300 dark:border-neutral-600 text-sm text-muted-foreground hover:text-foreground hover:bg-neutral-50 dark:hover:bg-neutral-800 snap-center transition-colors"
                        >
                            <Plus size={16} />
                            {t("views.newColumn")}
                        </button>
                    ) : (
                        <div className="flex-1 flex flex-col items-center justify-center gap-4 text-sm text-center text-muted-foreground">
                            {t("views.noColumns")}
                            <Button onClick={() => setColumnDialog({})}>
                                <Plus size={16} />
                                {t("views.newColumn")}
                            </Button>
                        </div>
                    )}
                </div>

                <DragOverlay>
                    {activeCard && <CardFace card={activeCard} className="shadow-lg cursor-grabbing" />}
                    {activeColumn && <ReadOnlyColumn column={activeColumn} className="h-full overflow-hidden shadow-lg cursor-grabbing" />}
                </DragOverlay>
            </DndContext>

            {columnDialog && (!columnDialog.columnId || editedColumn) && (
                <ColumnDialog
                    column={editedColumn}
                    saving={addColumn.isPending}
                    onSave={saveColumn}
                    onClose={() => setColumnDialog(null)}
                />
            )}
        </div>
    )
}

export default KanbanViewComponent
