import type { CalendarSlotData } from "@/types/view"

/** A slot's stored data; the oldest slots are a plain date. Null without a valid day. */
export function parseSlot(data: string): CalendarSlotData | null {
    let slot: CalendarSlotData
    try {
        slot = JSON.parse(data)
    } catch {
        slot = { date: data }
    }
    const date = String(slot?.date ?? "").slice(0, 10)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date))) return null
    return { ...slot, date }
}
