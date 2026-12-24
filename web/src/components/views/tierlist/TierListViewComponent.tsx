import { ReactNode, useMemo, useRef, useState } from "react"
import { useTranslation } from "react-i18next"
import {
    closestCenter,
    CollisionDetection,
    DndContext,
    DragEndEvent,
    DragOverEvent,
    DragOverlay,
    KeyboardSensor,
    MeasuringStrategy,
    MouseSensor,
    pointerWithin,
    TouchSensor,
    useDroppable,
    useSensor,
    useSensors,
} from "@dnd-kit/core"
import { arrayMove, rectSortingStrategy, SortableContext, sortableKeyboardCoordinates, useSortable } from "@dnd-kit/sortable"
import { CSS } from "@dnd-kit/utilities"
import { ImagePlus, LoaderCircle, Plus, SlidersHorizontal } from "lucide-react"
import { uploadFile } from "@/api/file"
import Loader from "@/components/loader/Loader"
import LoadError from "@/components/loaderror/LoadError"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { toast } from "@/stores/toast"
import TierCardDialog, { type CardForm } from "./TierCardDialog"
import TierCardFace from "./TierCardFace"
import TierSettingsDialog from "./TierSettingsDialog"
import { buildLayout, orderAtEnd, placeCard, textColorOn, UNRANKED, type TierCard, type TierLayout } from "./tiers"
import { useTierList } from "./use-tier-list"

interface Props {
    workspaceId: string
    viewId: string
    readOnly?: boolean
}

const tierOf = (layout: TierLayout, id: string) =>
    id in layout ? id : Object.keys(layout).find((tierId) => layout[tierId].includes(id))

/**
 * The tier under the pointer, then its card closest to the dragged one. A keyboard drag
 * has no pointer and takes whatever is closest.
 */
const detectCollision: CollisionDetection = (args) => {
    const isTier = (c: (typeof args.droppableContainers)[number]) => c.data.current?.tier === true
    if (!args.pointerCoordinates) return closestCenter(args)
    const [tier] = pointerWithin({ ...args, droppableContainers: args.droppableContainers.filter(isTier) })
    if (!tier) return []
    const cards = args.droppableContainers.filter((c) => c.data.current?.sortable?.containerId === tier.id)
    return cards.length > 0 ? closestCenter({ ...args, droppableContainers: cards }) : [tier]
}

const SortableCard = ({ card, onOpen }: { card: TierCard; onOpen: () => void }) => {
    const { t } = useTranslation()
    const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: card.id, attributes: { roleDescription: t("tierList.card") } })
    return (
        <button
            ref={setNodeRef}
            type="button"
            {...attributes}
            {...listeners}
            onClick={onOpen}
            style={{ transform: CSS.Translate.toString(transform), transition }}
            className={cn(
                "block rounded-md cursor-grab touch-manipulation [-webkit-touch-callout:none] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                isDragging && "opacity-30",
            )}
        >
            <TierCardFace card={card} />
        </button>
    )
}

const CardArea = ({ tierId, cardIds, className, children }: { tierId: string; cardIds: string[]; className?: string; children: ReactNode }) => {
    const { setNodeRef } = useDroppable({ id: tierId, data: { tier: true } })
    return (
        <SortableContext id={tierId} items={cardIds} strategy={rectSortingStrategy}>
            <div ref={setNodeRef} data-tier={tierId} className={cn("flex flex-wrap content-start gap-1.5 p-1.5 min-h-[92px] sm:min-h-[108px]", className)}>
                {children}
            </div>
        </SortableContext>
    )
}

/** Tiers with cards ranked on them, and the cards still to rank below. */
const TierListViewComponent = ({ workspaceId, viewId, readOnly = false }: Props) => {
    const { t } = useTranslation()
    const { tiers, cards, isLoading, isError, refetch, saveTiers, updateCards, addCard, removeCard } = useTierList(workspaceId, viewId)

    const cardsById = useMemo(() => new Map(cards.map((c) => [c.id, c])), [cards])
    const savedLayout = useMemo(() => buildLayout(tiers, cards), [tiers, cards])
    // While a card is dragged: where every card would be if it were dropped now.
    const [dragLayout, setDragLayout] = useState<TierLayout | null>(null)
    const [activeId, setActiveId] = useState<string | null>(null)
    const layout = dragLayout ?? savedLayout

    const scrollRef = useRef<HTMLDivElement>(null)
    const contentRef = useRef<HTMLDivElement>(null)
    const [dragHeight, setDragHeight] = useState<number>()
    // Where the pointer is on the page, and where it was when the card last changed tier.
    const pointerRef = useRef("")
    const movedAtRef = useRef("")

    // A card changing tier resizes both rows, which can put another row under a pointer that
    // didn't move. Following that would send the card back and forth forever, so it stays in
    // its new tier until the pointer moves or the page scrolls.
    const collisionDetection: CollisionDetection = (args) => {
        const at = args.pointerCoordinates
        pointerRef.current = at ? `${at.x},${at.y},${scrollRef.current?.scrollTop}` : ""
        if (at && pointerRef.current === movedAtRef.current) return [{ id: args.active.id }]
        return detectCollision(args)
    }

    const [editingTiers, setEditingTiers] = useState(false)
    const [cardDialog, setCardDialog] = useState<{ cardId?: string } | null>(null)
    const [uploading, setUploading] = useState(false)
    const imagesRef = useRef<HTMLInputElement>(null)

    const sensors = useSensors(
        useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
        // A short press first, so a swipe still scrolls the page.
        useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }),
        // Enter opens the card, so only Space picks it up.
        useSensor(KeyboardSensor, {
            coordinateGetter: sortableKeyboardCoordinates,
            keyboardCodes: { start: ["Space"], cancel: ["Escape"], end: ["Space", "Enter"] },
        }),
    )

    if (isLoading) return <Loader />
    if (isError) return <LoadError onRetry={refetch} />

    const endDrag = () => {
        setActiveId(null)
        setDragLayout(null)
        setDragHeight(undefined)
    }

    const handleDragOver = ({ active, over }: DragOverEvent) => {
        if (!over || !dragLayout) return
        const id = String(active.id)
        const overId = String(over.id)
        const from = tierOf(dragLayout, id)
        const to = tierOf(dragLayout, overId)
        if (!from || !to || from === to) return
        const target = [...dragLayout[to]]
        const at = target.indexOf(overId)
        target.splice(at === -1 ? target.length : at, 0, id)
        movedAtRef.current = pointerRef.current
        setDragLayout({ ...dragLayout, [from]: dragLayout[from].filter((c) => c !== id), [to]: target })
    }

    const handleDragEnd = ({ active, over }: DragEndEvent) => {
        const id = String(active.id)
        const tierId = over && dragLayout ? tierOf(dragLayout, id) : undefined
        if (over && dragLayout && tierId && cardsById.has(id)) {
            const ids = dragLayout[tierId]
            const overIndex = ids.indexOf(String(over.id))
            const next = overIndex === -1 ? ids : arrayMove(ids, ids.indexOf(id), overIndex)
            const unchanged = next.length === savedLayout[tierId]?.length && next.every((c, i) => c === savedLayout[tierId][i])
            // Cards deleted elsewhere during the drag are no longer in cardsById.
            if (!unchanged) updateCards.mutate(placeCard(id, tierId, next.filter((c) => cardsById.has(c)), cardsById))
        }
        endDrag()
    }

    const uploadImage = async (file: File) => {
        const res = await uploadFile(workspaceId, file)
        return `/api/v1/workspaces/${workspaceId}/files/${res.filename}`
    }

    const addImages = async (files: File[]) => {
        setUploading(true)
        let order = orderAtEnd(savedLayout[UNRANKED], cardsById)
        let failed = false
        for (const file of files) {
            try {
                const image = await uploadImage(file)
                await addCard.mutateAsync({ title: file.name.replace(/\.[^.]+$/, "") || file.name, data: { image, order: order++ } })
            } catch {
                failed = true
            }
        }
        setUploading(false)
        if (failed) toast.error(t("tierList.imageUploadFailed"))
    }

    const editedCard = cardDialog?.cardId ? cardsById.get(cardDialog.cardId) : undefined

    const saveCard = ({ title, image, note, tierId }: CardForm) => {
        const close = { onSuccess: () => setCardDialog(null) }
        const target = tierId === UNRANKED ? undefined : tierId
        const stays = editedCard && savedLayout[tierId]?.includes(editedCard.id)
        const order = stays ? editedCard.data.order : orderAtEnd(savedLayout[tierId] ?? [], cardsById)
        const data = { tierId: target, order, image, note }
        if (editedCard) updateCards.mutate([{ id: editedCard.id, title, data }], close)
        else addCard.mutate({ title, data }, close)
    }

    const deleteCard = () => {
        if (editedCard && window.confirm(t("tierList.deleteCardConfirm"))) {
            removeCard.mutate(editedCard.id, { onSuccess: () => setCardDialog(null) })
        }
    }

    const renderCards = (ids: string[]) => ids.map((id) => {
        const card = cardsById.get(id)
        if (!card) return null
        return readOnly
            ? <TierCardFace key={id} card={card} />
            : <SortableCard key={id} card={card} onOpen={() => setCardDialog({ cardId: id })} />
    })

    const titleOf = (id: string | number) => cardsById.get(String(id))?.title ?? ""
    const tierNameOf = (id: string | number | undefined) => {
        const tierId = id === undefined ? undefined : tierOf(layout, String(id))
        return tiers.find((tier) => tier.id === tierId)?.name ?? t("tierList.unranked")
    }
    const activeCard = activeId ? cardsById.get(activeId) : undefined

    return (
        <div ref={scrollRef} className="h-full overflow-y-auto [overflow-anchor:none] p-3 sm:p-4 bg-white dark:bg-neutral-900">
            {/* Never shorter than when the drag began, or a page scrolled to its end would jump. */}
            <div ref={contentRef} style={{ minHeight: dragHeight }}>
                {!readOnly && (
                    <div className="flex flex-wrap gap-2 mb-3">
                        <Button size="sm" onClick={() => setCardDialog({})}>
                            <Plus size={14} />
                            {t("tierList.addCard")}
                        </Button>
                        <Button size="sm" variant="outline" disabled={uploading} onClick={() => imagesRef.current?.click()}>
                            {uploading ? <LoaderCircle size={14} className="animate-spin" /> : <ImagePlus size={14} />}
                            {t("tierList.addImages")}
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => setEditingTiers(true)}>
                            <SlidersHorizontal size={14} />
                            {t("tierList.customizeTiers")}
                        </Button>
                        <input
                            ref={imagesRef}
                            type="file"
                            accept="image/*"
                            multiple
                            className="hidden"
                            onChange={(e) => {
                                const files = Array.from(e.target.files ?? [])
                                e.target.value = ""
                                if (files.length > 0) addImages(files)
                            }}
                        />
                    </div>
                )}

                <DndContext
                    sensors={sensors}
                    collisionDetection={collisionDetection}
                    // Rows grow and shrink as cards move between them.
                    measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
                    accessibility={{
                        screenReaderInstructions: { draggable: t("tierList.dragInstructions") },
                        announcements: {
                            onDragStart: ({ active }) => titleOf(active.id),
                            onDragOver: ({ active, over }) => `${titleOf(active.id)}: ${tierNameOf(over?.id)}`,
                            onDragEnd: ({ active, over }) => `${titleOf(active.id)}: ${tierNameOf(over?.id)}`,
                            onDragCancel: ({ active }) => titleOf(active.id),
                        },
                    }}
                    onDragStart={({ active }) => {
                        setActiveId(String(active.id))
                        setDragLayout(savedLayout)
                        setDragHeight(contentRef.current?.offsetHeight)
                        movedAtRef.current = ""
                    }}
                    onDragOver={handleDragOver}
                    onDragEnd={handleDragEnd}
                    onDragCancel={endDrag}
                >
                    <div className="rounded-lg overflow-hidden border border-neutral-200 dark:border-neutral-700 divide-y divide-neutral-200 dark:divide-neutral-700">
                        {tiers.map((tier) => (
                            <div key={tier.id} className="flex">
                                <div
                                    className="shrink-0 w-16 sm:w-28 flex items-center justify-center p-1 sm:p-2 text-center font-semibold text-sm sm:text-lg leading-tight [overflow-wrap:anywhere]"
                                    style={{ backgroundColor: tier.color, color: textColorOn(tier.color) }}
                                >
                                    {tier.name}
                                </div>
                                <CardArea tierId={tier.id} cardIds={layout[tier.id] ?? []} className="flex-1 min-w-0 bg-neutral-50 dark:bg-neutral-800">
                                    {renderCards(layout[tier.id] ?? [])}
                                </CardArea>
                            </div>
                        ))}
                    </div>

                    {(!readOnly || layout[UNRANKED].length > 0) && (
                        <div className="mt-4">
                            <div className="mb-1.5 text-sm font-medium text-muted-foreground">{t("tierList.unranked")}</div>
                            <CardArea tierId={UNRANKED} cardIds={layout[UNRANKED]} className="rounded-lg border border-dashed border-neutral-300 dark:border-neutral-600">
                                {renderCards(layout[UNRANKED])}
                                {cards.length === 0 && (
                                    <div className="m-auto px-4 text-sm text-center text-muted-foreground">{t("tierList.empty")}</div>
                                )}
                            </CardArea>
                        </div>
                    )}

                    <DragOverlay>{activeCard && <TierCardFace card={activeCard} className="shadow-lg cursor-grabbing" />}</DragOverlay>
                </DndContext>
            </div>

            {editingTiers && (
                <TierSettingsDialog
                    tiers={tiers}
                    onSave={(next) => { saveTiers.mutate(next); setEditingTiers(false) }}
                    onClose={() => setEditingTiers(false)}
                />
            )}
            {cardDialog && (!cardDialog.cardId || editedCard) && (
                <TierCardDialog
                    card={editedCard}
                    tierId={(editedCard && tierOf(savedLayout, editedCard.id)) ?? UNRANKED}
                    tiers={tiers}
                    saving={addCard.isPending || updateCards.isPending}
                    uploadImage={uploadImage}
                    onSave={saveCard}
                    onDelete={deleteCard}
                    onClose={() => setCardDialog(null)}
                />
            )}
        </div>
    )
}

export default TierListViewComponent
