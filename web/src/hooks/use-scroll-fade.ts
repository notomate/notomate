import { useEffect, useRef, useState } from "react"

/** How far the content fades at an edge it continues past, in pixels. */
export const SCROLL_FADE = 24

/**
 * Fades the top or bottom edge of a scrolling list while there is more to see
 * that way. Put `ref` and `style` on the scrolling element, and its items in a
 * single child, so that a change of their height is noticed too.
 */
export const useScrollFade = <T extends HTMLElement>() => {
    const ref = useRef<T>(null)
    const [hidden, setHidden] = useState({ above: false, below: false })

    useEffect(() => {
        const element = ref.current
        if (!element) return
        const update = () => {
            const above = element.scrollTop > 1
            const below = element.scrollTop + element.clientHeight < element.scrollHeight - 1
            setHidden((prev) => (prev.above === above && prev.below === below ? prev : { above, below }))
        }
        const observer = new ResizeObserver(update)
        observer.observe(element)
        if (element.firstElementChild) observer.observe(element.firstElementChild)
        element.addEventListener("scroll", update, { passive: true })
        return () => {
            observer.disconnect()
            element.removeEventListener("scroll", update)
        }
    }, [])

    const maskImage = hidden.above || hidden.below
        ? `linear-gradient(to bottom, transparent, black ${hidden.above ? SCROLL_FADE : 0}px, black calc(100% - ${hidden.below ? SCROLL_FADE : 0}px), transparent)`
        : undefined

    return { ref, style: { maskImage, WebkitMaskImage: maskImage } }
}
