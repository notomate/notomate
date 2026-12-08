import { useEffect } from "react"

const APP_NAME = "Notomate"

/** Names the browser tab after the current page; undefined leaves the title alone. */
export default function useDocumentTitle(title?: string) {
    useEffect(() => {
        if (!title) return
        document.title = `${title} · ${APP_NAME}`
        return () => { document.title = APP_NAME }
    }, [title])
}
