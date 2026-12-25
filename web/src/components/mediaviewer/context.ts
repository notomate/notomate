import { createContext, RefObject } from "react"

export interface MediaItem {
    type: "image" | "video" | "audio"
    src: string
    name?: string
    /** Original dimensions of an image, when known. */
    width?: number | null
    height?: number | null
}

/** An item plus the thumbnail that was on the page when the viewer opened. */
export interface ViewerItem extends MediaItem {
    placeholderSrc?: string
}

export interface MediaEntry {
    item: RefObject<MediaItem>
    element: RefObject<HTMLElement>
}

export interface MediaViewerContextValue {
    /** Adds an entry to the viewer's items; returns a function that removes it. */
    register: (entry: MediaEntry) => () => void
    open: (entry: MediaEntry) => void
}

export const MediaViewerContext = createContext<MediaViewerContextValue | null>(null)
