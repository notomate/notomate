import type { Tier, TierCardData, TierListViewData, View, ViewObject } from "@/types/view"

/** Where cards wait until they are ranked; also takes the cards of deleted tiers. */
export const UNRANKED = "unranked"

export const TIER_COLORS = ["#ff7f7f", "#ffbf7f", "#ffdf7f", "#bfff7f", "#7fdfff", "#bf9fff", "#ff9fdf", "#cfcfcf"]

export const LETTER_TIERS = ["S", "A", "B", "C"]

/** What a tier list shows until its tiers are first saved. The ids are fixed, so cards can already refer to them. */
const DEFAULT_TIERS: Tier[] = LETTER_TIERS.map((name, i) => ({ id: `tier-${i + 1}`, name, color: TIER_COLORS[i] }))

export interface TierCard {
    id: string
    title: string
    data: TierCardData
}

/** Card ids per tier id, plus the unranked ones, in display order. */
export type TierLayout = Record<string, string[]>

const parse = <T,>(json: string | undefined): Partial<T> => {
    try {
        const value = JSON.parse(json || "{}")
        return value && typeof value === "object" ? value : {}
    } catch {
        return {}
    }
}

export const newTierId = () => `tier-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`

export const readTiers = (view: Pick<View, "data"> | undefined): Tier[] => {
    const { tiers } = parse<TierListViewData>(view?.data)
    if (!Array.isArray(tiers) || tiers.length === 0) return DEFAULT_TIERS
    return tiers.map((tier, i) => ({ ...tier, color: /^#[0-9a-f]{6}$/i.test(tier.color) ? tier.color : TIER_COLORS[i % TIER_COLORS.length] }))
}

export const readCards = (objects: ViewObject[]): TierCard[] =>
    objects
        .filter((o) => o.type === "tier_card")
        .map((o) => {
            const data = parse<TierCardData>(o.data)
            return { id: o.id, title: o.name, data: { ...data, order: Number(data.order) || 0 } }
        })

export const buildLayout = (tiers: Tier[], cards: TierCard[]): TierLayout => {
    const layout: TierLayout = { [UNRANKED]: [] }
    for (const tier of tiers) layout[tier.id] = []
    for (const card of [...cards].sort((a, b) => a.data.order - b.data.order)) {
        (layout[card.data.tierId ?? UNRANKED] ?? layout[UNRANKED]).push(card.id)
    }
    return layout
}

/** Order value that puts a card after everything in `ids`. */
export const orderAtEnd = (ids: string[], cards: Map<string, TierCard>) =>
    ids.reduce((max, id) => Math.max(max, cards.get(id)?.data.order ?? 0), 0) + 1

/**
 * New data for the cards that change when `cardId` lands in `tierId`, whose cards are
 * then `ids`. Usually only the moved card, placed halfway between its neighbours; the
 * whole tier is renumbered when no value fits between them.
 */
export const placeCard = (cardId: string, tierId: string, ids: string[], cards: Map<string, TierCard>) => {
    const target = tierId === UNRANKED ? undefined : tierId
    const at = ids.indexOf(cardId)
    const prev = cards.get(ids[at - 1])?.data.order
    const next = cards.get(ids[at + 1])?.data.order
    const order =
        prev === undefined ? (next === undefined ? 1 : next - 1)
        : next === undefined ? prev + 1
        : (prev + next) / 2

    if ((prev === undefined || order > prev) && (next === undefined || order < next)) {
        return [{ id: cardId, data: { ...cards.get(cardId)!.data, tierId: target, order } }]
    }
    return ids.map((id, i) => ({ id, data: { ...cards.get(id)!.data, tierId: target, order: i + 1 } }))
}

/** Black or white, whichever reads better on a #rrggbb background. */
export const textColorOn = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
    return r * 0.299 + g * 0.587 + b * 0.114 < 140 ? "#ffffff" : "#171717"
}
