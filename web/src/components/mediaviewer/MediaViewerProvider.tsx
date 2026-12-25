import { ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react"
import { MediaEntry, MediaViewerContext, ViewerItem } from "./context"
import MediaViewer from "./MediaViewer"

const toViewerItem = ({ item, element }: MediaEntry): ViewerItem => {
    const img = element.current?.querySelector("img") ?? element.current
    const loaded = img instanceof HTMLImageElement && img.complete && img.naturalWidth > 0
    return { ...item.current!, placeholderSrc: loaded ? img.currentSrc : undefined }
}

interface MediaViewerProviderProps {
    children: ReactNode
    onClosed?: () => void
}

/**
 * Full-screen viewer for the images, videos and audio wrapped in MediaView
 * below it. Browser back (or the phone's back gesture) closes the viewer
 * instead of leaving the page: opening it adds a history entry for the same
 * URL, and closing it any other way takes that entry back out.
 */
const MediaViewerProvider = ({ children, onClosed }: MediaViewerProviderProps) => {
    const entries = useRef(new Set<MediaEntry>())
    const openRef = useRef(false)
    const onClosedRef = useRef(onClosed)
    useEffect(() => { onClosedRef.current = onClosed })
    const [view, setView] = useState<{ items: ViewerItem[]; index: number } | null>(null)

    useEffect(() => {
        const handlePopState = () => {
            if (!openRef.current) return
            openRef.current = false
            setView(null)
            onClosedRef.current?.()
        }
        window.addEventListener("popstate", handlePopState)
        return () => window.removeEventListener("popstate", handlePopState)
    }, [])

    const context = useMemo(() => ({
        register: (entry: MediaEntry) => {
            entries.current.add(entry)
            return () => { entries.current.delete(entry) }
        },
        open: (entry: MediaEntry) => {
            if (openRef.current) return
            // Entries register in mount order, which differs from the page's
            // order once blocks are inserted or moved.
            const sorted = [...entries.current]
                .filter(e => e.element.current)
                .sort((a, b) =>
                    a.element.current!.compareDocumentPosition(b.element.current!) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1)
            openRef.current = true
            // Keeps the router's own state, so it sees the same location on the way back.
            history.pushState({ ...history.state, mediaViewerOpen: true }, "")
            setView({ items: sorted.map(toViewerItem), index: Math.max(0, sorted.indexOf(entry)) })
        },
    }), [])

    const handleClose = useCallback(() => {
        if (!openRef.current) return
        openRef.current = false
        setView(null)
        history.back()
        onClosedRef.current?.()
    }, [])

    return (
        <MediaViewerContext.Provider value={context}>
            {children}
            {view && <MediaViewer items={view.items} startIndex={view.index} onClose={handleClose} />}
        </MediaViewerContext.Provider>
    )
}

export default MediaViewerProvider
