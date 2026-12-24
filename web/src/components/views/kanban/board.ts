import type { KanbanCardData, KanbanColumnData, KanbanViewData, View, ViewObject } from "@/types/view"

export const COLUMN_COLORS = ["#ef4444", "#f97316", "#eab308", "#22c55e", "#06b6d4", "#3b82f6", "#8b5cf6", "#ec4899"]

export interface KanbanColumn {
    id: string
    name: string
    color?: string
    cards: KanbanCardData[]
}

/** Card ids per column id, in display order. */
export type KanbanLayout = Record<string, string[]>

/** A change to the board's columns. Columns it leaves alone must be returned as they were. */
export type BoardChange = (columns: KanbanColumn[]) => KanbanColumn[]

const parse = <T,>(json: string | undefined): Partial<T> => {
    try {
        const value = JSON.parse(json || "{}")
        return value && typeof value === "object" ? value : {}
    } catch {
        return {}
    }
}

/** crypto.randomUUID is missing when the app is served over plain http. */
export const newCardId = () => `card-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`

const readColumn = (object: ViewObject): KanbanColumn => {
    const { color, items } = parse<KanbanColumnData>(object.data)
    return { id: object.id, name: object.name, color, cards: Array.isArray(items) ? items : [] }
}

/** The columns in display order. New columns are not in the view's list yet and go last. */
export const readBoard = (view: Pick<View, "data"> | undefined, objects: ViewObject[]): KanbanColumn[] => {
    const { columns: ids } = parse<KanbanViewData>(view?.data)
    const position = new Map(Array.isArray(ids) ? ids.map((id, i) => [id, i]) : [])
    // Boards from before the view kept the order have it on each column.
    const orderOf = (o: ViewObject) =>
        (position.size > 0 ? position.get(o.id) : parse<{ order: number }>(o.data).order) ?? Infinity

    // A move that failed halfway leaves its card in both columns; show it once.
    const seen = new Set<string>()
    return objects
        .filter((o) => o.type === "kanban_column")
        .map((o) => ({ o, order: orderOf(o) }))
        .sort((a, b) => (a.order === b.order ? 0 : a.order - b.order))
        .map(({ o }) => {
            const column = readColumn(o)
            return { ...column, cards: column.cards.filter((c) => !seen.has(c.id) && seen.add(c.id)) }
        })
}

/** View data with the columns in this order, keeping whatever else is stored there. */
export const withColumnOrder = (view: Pick<View, "data"> | undefined, columns: string[]) =>
    JSON.stringify({ ...parse<KanbanViewData>(view?.data), columns })

/** Applies a change to the stored columns and lists the ones to save, those that gained a card first. */
export const applyChange = (objects: ViewObject[], change: BoardChange) => {
    const before = objects.filter((o) => o.type === "kanban_column").map(readColumn)
    const unchanged = new Set(before)
    const changed = change(before).filter((column) => !unchanged.has(column))
    const byId = new Map(changed.map((column) => [column.id, column]))
    const sizeBefore = new Map(before.map((column) => [column.id, column.cards.length]))

    const next = objects.map((o) => {
        const column = byId.get(o.id)
        if (!column) return o
        const data = { ...parse<KanbanColumnData>(o.data), color: column.color, items: column.cards }
        return { ...o, name: column.name, data: JSON.stringify(data) }
    })
    // Saved in this order, a move that fails halfway duplicates the card instead of losing it.
    const gained = (o: ViewObject) => byId.get(o.id)!.cards.length - sizeBefore.get(o.id)!
    const toSave = next.filter((o) => byId.has(o.id)).sort((a, b) => gained(b) - gained(a))
    return { next, toSave }
}

export const addCard = (columnId: string, card: KanbanCardData): BoardChange => (columns) =>
    columns.map((column) => (column.id === columnId ? { ...column, cards: [...column.cards, card] } : column))

export const renameCard = (cardId: string, title: string): BoardChange => (columns) =>
    columns.map((column) =>
        column.cards.some((c) => c.id === cardId)
            ? { ...column, cards: column.cards.map((c) => (c.id === cardId ? { ...c, title } : c)) }
            : column)

export const removeCard = (cardId: string): BoardChange => (columns) =>
    columns.map((column) =>
        column.cards.some((c) => c.id === cardId)
            ? { ...column, cards: column.cards.filter((c) => c.id !== cardId) }
            : column)

/** Puts a card in a column before `beforeId`, or last without it. */
export const moveCard = (cardId: string, columnId: string, beforeId?: string): BoardChange => (columns) => {
    const card = columns.flatMap((column) => column.cards).find((c) => c.id === cardId)
    // Deleted by someone else in the meantime.
    if (!card || !columns.some((column) => column.id === columnId)) return columns
    return removeCard(cardId)(columns).map((column) => {
        if (column.id !== columnId) return column
        const at = column.cards.findIndex((c) => c.id === beforeId)
        const cards = [...column.cards]
        cards.splice(at === -1 ? cards.length : at, 0, card)
        return { ...column, cards }
    })
}

export const editColumn = (columnId: string, name: string, color: string | undefined): BoardChange => (columns) =>
    columns.map((column) => (column.id === columnId ? { ...column, name, color } : column))
