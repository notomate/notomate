import type { CalendarEntry } from "@/components/calendar/calendar-entries"
import type { CalendarSlotData, ViewObject } from "@/types/view"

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

export interface CalendarSlot {
    object: ViewObject
    data: CalendarSlotData
}

/** A view's slots in the order they start. */
export const toSlots = (objects: ViewObject[]): CalendarSlot[] => objects
    .flatMap((object) => {
        const data = object.type === "calendar_slot" ? parseSlot(object.data) : null
        return data ? [{ object, data }] : []
    })
    .sort((a, b) => `${a.data.date} ${a.data.start_time ?? ""}`.localeCompare(`${b.data.date} ${b.data.start_time ?? ""}`))

export const slotEntries = (slots: CalendarSlot[]): CalendarEntry[] => slots.map(({ object, data }) => (
    { id: object.id, title: object.name, times: data, color: data.color }
))
