import { useEffect, useRef } from "react"
import { useTranslation } from "react-i18next"
import { TiktokIcon } from "@/components/noteeditor/icons"
import ClickToLoad from "../shared/ClickToLoad"
import { extractTiktokVideoId } from "./tiktokUrl"

/** A TikTok video, loaded on click. */
const TiktokPost: React.FC<{ url: string }> = ({ url }) => {
  const { t } = useTranslation()
  const videoId = extractTiktokVideoId(url)
  if (!videoId) return null
  return (
    <ClickToLoad site={t('editor.TiktokEmbed')} icon={<TiktokIcon />} url={url}>
      <TiktokPlayer url={url} videoId={videoId} />
    </ClickToLoad>
  )
}

const TiktokPlayer: React.FC<{ url: string; videoId: string }> = ({ url, videoId }) => {
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const container = containerRef.current
    if (!container) return
    container.innerHTML = ''

    const blockquote = document.createElement('blockquote')
    blockquote.className = 'tiktok-embed'
    blockquote.setAttribute('cite', url)
    blockquote.setAttribute('data-video-id', videoId)
    blockquote.style.cssText = 'max-width:605px;min-width:325px;'
    blockquote.appendChild(document.createElement('section'))
    container.appendChild(blockquote)

    document.getElementById('tiktok-embed-js')?.remove()
    const script = document.createElement('script')
    script.id = 'tiktok-embed-js'
    script.src = 'https://www.tiktok.com/embed.js'
    script.async = true
    container.appendChild(script)

    return () => {
      container.innerHTML = ''
    }
  }, [url, videoId])

  return <div ref={containerRef} />
}

export default TiktokPost
