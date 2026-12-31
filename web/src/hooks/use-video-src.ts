import { useEffect, useState } from "react"
import axios from "axios"

const WORKSPACE_FILE = /^\/api\/v1\/workspaces\/[^/]+\/files\/[^/?#]+$/

// How long an original is used before asking again whether its smaller copy
// is finished.
const ORIGINAL_TTL_MS = 60_000

const known = new Map<string, { url: string; expires: number }>()
const pending = new Map<string, Promise<string>>()

const lookUp = (src: string): string | undefined => {
    if (!WORKSPACE_FILE.test(src)) return src
    const entry = known.get(src)
    return entry && entry.expires > Date.now() ? entry.url : undefined
}

const resolve = (src: string): Promise<string> => {
    let request = pending.get(src)
    if (!request) {
        request = axios.get<{ compressed: boolean }>(`${src}/playback`, { withCredentials: true, timeout: 5_000 })
            .then(res => res.data.compressed, () => false)
            .then(compressed => {
                const url = compressed ? `${src}?compressed=1` : src
                known.set(src, { url, expires: compressed ? Infinity : Date.now() + ORIGINAL_TTL_MS })
                pending.delete(src)
                return url
            })
        pending.set(src, request)
    }
    return request
}

/**
 * URL to play a video from: the smaller copy the API made of a workspace
 * video, or src itself when there is none (yet). Undefined until that is
 * known; it then stays the same, so a playing video is never swapped.
 */
export const useVideoSrc = (src?: string | null): string | undefined => {
    const [resolved, setResolved] = useState(() => ({ src, url: src ? lookUp(src) : undefined }))

    useEffect(() => {
        if (!src || (resolved.src === src && resolved.url)) return
        let cancelled = false
        void resolve(src).then(url => {
            if (!cancelled) setResolved({ src, url })
        })
        return () => { cancelled = true }
    }, [src, resolved])

    return resolved.src === src ? resolved.url : undefined
}
