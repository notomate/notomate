import { ReactNode, useEffect, useRef, useState } from "react"
import { useTranslation } from "react-i18next"
import { LoaderCircle } from "lucide-react"

// Shown if the page loads but never reports its height.
const FALLBACK_HEIGHT = 600

interface Props {
  /** The post's embed page. */
  src: string
  site: string
  icon: ReactNode
  /** The height in a message from the embed page, or a falsy value if the message is about something else. */
  readHeight: (data: unknown) => number | undefined
}

/**
 * A post in its site's embed page, as tall as the page says it is. The sites'
 * own embed.js scripts are deliberately not used: they are made for pages that
 * load once, so posts opened by in-app navigation stayed blank. All they add is
 * the resizing done here.
 */
const PostFrame: React.FC<Props> = ({ src, site, icon, readHeight }) => {
  const { t } = useTranslation()
  const frameRef = useRef<HTMLIFrameElement>(null)
  const [height, setHeight] = useState(0)
  const [visit, setVisit] = useState(0)

  useEffect(() => {
    const handleMessage = (e: MessageEvent) => {
      if (e.origin !== new URL(src).origin || e.source !== frameRef.current?.contentWindow) return
      try {
        const reported = readHeight(e.data)
        if (reported && reported > 0) setHeight(reported)
      } catch {
        // not a message about the size
      }
    }
    // Pages restored by the browser's back button come back with a blank frame.
    const handlePageShow = (e: PageTransitionEvent) => {
      if (e.persisted) setVisit(v => v + 1)
    }
    window.addEventListener('message', handleMessage)
    window.addEventListener('pageshow', handlePageShow)
    return () => {
      window.removeEventListener('message', handleMessage)
      window.removeEventListener('pageshow', handlePageShow)
    }
  }, [src, readHeight])

  return (
    <>
      {!height && (
        <div className="flex items-center justify-center gap-2 py-12 rounded border border-black/10 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-muted-foreground">
          {icon}
          <LoaderCircle size={16} className="animate-spin" />
          <span className="text-sm">{t('editor.embed.loading', { site })}</span>
        </div>
      )}
      <iframe
        key={visit}
        ref={frameRef}
        src={src}
        title={site}
        className="block w-full rounded bg-white"
        style={{ height }}
        scrolling="no"
        allow="encrypted-media; fullscreen; picture-in-picture; web-share"
        onLoad={() => setHeight(h => h || FALLBACK_HEIGHT)}
      />
    </>
  )
}

export default PostFrame
