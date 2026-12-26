import { CalendarClock, CalendarDays, Hash, House, ListTodo, Pin, SlidersHorizontal, Star, UserRound, type LucideIcon } from "lucide-react"
import { BLOCK_KINDS } from "@/components/notefilter/note-filters"

/** The page's URL parameters that are not filters: the search, the kind of view and the workspace. */
const NOT_FILTERS = ["q", "view", "workspace"]

// Stands for the day the view is opened.
const TODAY = "today"

export const newHomeViewId = () => `view-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`

const sorted = (entries: string[][]) => entries.map(([k, v]) => `${k}=${v}`).sort().join("&")

/** The filters in the page's URL. */
const urlFilters = (url: URLSearchParams) => [...url].filter(([key]) => !NOT_FILTERS.includes(key))

const resolve = (filters: string, today: string) =>
    [...new URLSearchParams(filters)].map(([key, value]) => [
        key,
        (key === "eventFrom" || key === "eventTo") && value === TODAY ? today : value,
    ])

/** Whether the URL has exactly these filters; "" for none. */
export const isApplied = (filters: string, url: URLSearchParams, today: string) =>
    sorted(resolve(filters, today)) === sorted(urlFilters(url))

/** Replaces the URL's filters. */
export const applyFilters = (filters: string, url: URLSearchParams, today: string) => {
    for (const [key] of urlFilters(url)) url.delete(key)
    for (const [key, value] of resolve(filters, today)) url.append(key, value)
}

/** The URL's filters as a view stores them: today's date keeps meaning today. */
export const captureFilters = (url: URLSearchParams, today: string) =>
    new URLSearchParams(urlFilters(url).map(([key, value]) => [
        key,
        (key === "eventFrom" || key === "eventTo") && value === today ? TODAY : value,
    ])).toString()

/** An icon for what the view filters by. */
export const homeViewIcon = (filters: string): LucideIcon => {
    const p = new URLSearchParams(filters)
    if (!p.size) return House
    if (p.has("pinned")) return Pin
    if (p.has("tasks")) return ListTodo
    if (p.has("eventFrom") || p.has("eventTo")) return CalendarClock
    if (p.has("tag")) return Hash
    if (p.has("minRating")) return Star
    const kind = p.get("blockKinds")?.split(",")[0]
    if (kind) return BLOCK_KINDS.find((k) => k.id === kind)?.icon ?? SlidersHorizontal
    if (p.has("creator")) return UserRound
    if (p.has("datePreset")) return CalendarDays
    return SlidersHorizontal
}
