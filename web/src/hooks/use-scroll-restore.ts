import { RefObject, useEffect, useLayoutEffect, useRef } from "react"
import { useLocation } from "react-router-dom"

/** Scroll offsets by history entry, for as long as the tab is open. */
const positions = new Map<string, number>()

/**
 * Remembers a scroll container's offset for the current history entry and
 * restores it when the user comes back to that entry. `ready` is whether the
 * container shows its content, so there is something to scroll.
 */
export default function useScrollRestore(ref: RefObject<HTMLElement | null>, ready: boolean) {
    const { key } = useLocation()
    const restored = useRef(false)

    useLayoutEffect(() => {
        if (!ready || restored.current) return
        restored.current = true
        const top = positions.get(key)
        if (top && ref.current) ref.current.scrollTop = top
    }, [ready, key, ref])

    useEffect(() => {
        const el = ref.current
        if (!ready || !el) return
        const save = () => positions.set(key, el.scrollTop)
        // Replacing the URL (e.g. a filter change) makes a new entry at this offset.
        save()
        el.addEventListener("scroll", save, { passive: true })
        return () => el.removeEventListener("scroll", save)
    }, [ready, key, ref])
}
