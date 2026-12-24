import { ReactNode, useCallback, useEffect, useRef } from "react"
import { PhotoProvider } from "react-photo-view"

/**
 * PhotoProvider whose lightbox closes on browser back (or the phone's back
 * gesture) instead of leaving the page. Opening it adds a history entry for
 * the same URL; closing it any other way takes that entry back out.
 */
const BackClosablePhotoProvider = ({ children }: { children: ReactNode }) => {
    const openRef = useRef(false)
    const closeRef = useRef<(() => void) | null>(null)

    useEffect(() => {
        const handlePopState = () => {
            if (!openRef.current) return
            openRef.current = false
            closeRef.current?.()
        }
        window.addEventListener("popstate", handlePopState)
        return () => window.removeEventListener("popstate", handlePopState)
    }, [])

    const handleVisibleChange = useCallback((visible: boolean) => {
        if (visible === openRef.current) return
        openRef.current = visible
        if (visible) {
            // Keeps the router's own state, so it sees the same location on the way back.
            history.pushState({ ...history.state, photoViewOpen: true }, "")
        } else {
            history.back()
        }
    }, [])

    return (
        <PhotoProvider
            onVisibleChange={handleVisibleChange}
            overlayRender={({ onClose }) => {
                closeRef.current = onClose
                return null
            }}
        >
            {children}
        </PhotoProvider>
    )
}

export default BackClosablePhotoProvider
