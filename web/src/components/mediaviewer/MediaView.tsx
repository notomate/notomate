import { cloneElement, MouseEvent, ReactElement, Ref, useContext, useLayoutEffect, useRef } from "react"
import { MediaEntry, MediaItem, MediaViewerContext } from "./context"

interface MediaViewProps {
    item: MediaItem
    /** The thumbnail; must accept a ref to its DOM element and onClick. */
    children: ReactElement<{ ref?: Ref<HTMLElement>; onClick?: (e: MouseEvent<HTMLElement>) => void }>
}

/**
 * Adds an item to the surrounding MediaViewerProvider and opens the viewer on
 * it when the child is clicked. Items are paged through in document order.
 */
const MediaView = ({ item, children }: MediaViewProps) => {
    const viewer = useContext(MediaViewerContext)
    const element = useRef<HTMLElement>(null)
    const itemRef = useRef(item)
    const entry = useRef<MediaEntry>({ item: itemRef, element })

    useLayoutEffect(() => {
        itemRef.current = item
    })

    useLayoutEffect(() => viewer?.register(entry.current), [viewer])

    return cloneElement(children, {
        ref: element,
        onClick: (e: MouseEvent<HTMLElement>) => {
            children.props.onClick?.(e)
            viewer?.open(entry.current)
        },
    })
}

export default MediaView
