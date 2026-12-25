import { useEffect, useRef, useState } from "react"
import { useTranslation } from "react-i18next"
import { LoaderCircle } from "lucide-react"
import { InstagramIcon } from "@/components/noteeditor/icons"
import { instagramPostUrl } from "./instagramUrl"

// Shown if Instagram loads but never reports its height.
const FALLBACK_HEIGHT = 600

/**
 * An Instagram post in its embed page. Instagram's embed.js is deliberately not
 * used: it only runs once per page load, so posts opened by in-app navigation
 * stayed blank. All it adds is the resizing done here.
 */
const InstagramPost: React.FC<{ url: string }> = ({ url }) => {
  const postUrl = instagramPostUrl(url)
  // Keyed so another post starts from its own loading state.
  return postUrl && <InstagramFrame key={postUrl} postUrl={postUrl} />
}

const InstagramFrame: React.FC<{ postUrl: string }> = ({ postUrl }) => {
  const { t } = useTranslation()
  const frameRef = useRef<HTMLIFrameElement>(null)
  const [height, setHeight] = useState(0)

  useEffect(() => {
    const handleMessage = (e: MessageEvent) => {
      if (e.origin !== 'https://www.instagram.com' || e.source !== frameRef.current?.contentWindow) return
      try {
        const { type, details } = typeof e.data === 'string' ? JSON.parse(e.data) : e.data
        if (type === 'MEASURE' && details.height > 0) setHeight(details.height)
      } catch {
        // not a message about the size
      }
    }
    window.addEventListener('message', handleMessage)
    return () => window.removeEventListener('message', handleMessage)
  }, [])

  return (
    <div className="max-w-[540px]">
      {!height && (
        <div className="flex items-center justify-center gap-2 py-12 rounded border border-black/10 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-muted-foreground">
          <InstagramIcon />
          <LoaderCircle size={16} className="animate-spin" />
          <span className="text-sm">{t('editor.embed.loading', { site: t('editor.InstagramEmbed') })}</span>
        </div>
      )}
      <iframe
        ref={frameRef}
        src={`${postUrl}embed/captioned/`}
        title="Instagram"
        className="block w-full rounded bg-white"
        style={{ height }}
        scrolling="no"
        allow="encrypted-media; fullscreen; picture-in-picture; web-share"
        onLoad={() => setHeight(h => h || FALLBACK_HEIGHT)}
      />
    </div>
  )
}

export default InstagramPost
