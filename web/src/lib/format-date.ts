/**
 * An API timestamp as a date in the given UI language. Some timestamps are
 * Go's "2026-01-02 15:04:05.9 +0000 UTC", which Safari can't parse; their
 * date part still is.
 */
export const formatApiDate = (value: string, lang: string): string => {
    const date = new Date(value)
    if (!Number.isNaN(date.getTime())) return date.toLocaleDateString(lang)
    const day = new Date(`${value.slice(0, 10)}T00:00:00`)
    return Number.isNaN(day.getTime()) ? "" : day.toLocaleDateString(lang)
}
