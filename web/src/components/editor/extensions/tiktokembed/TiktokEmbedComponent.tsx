import { NodeViewProps, NodeViewWrapper } from "@/components/noteeditor/nodeView"
import { Edit3, LoaderCircle } from "lucide-react"
import { useState, useRef, useEffect } from "react"
import { useTranslation } from "react-i18next"
import { useDragMenu, NodeTouchMenu } from "@/components/editor/DragMenuContext"
import { isShareLink, resolveShareLink } from "@/api/shareLink"
import { extractTiktokVideoId, isValidTiktokUrl } from "./tiktokUrl"

const TiktokIcon = () => (
  <svg height="18" width="18" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" className="fill-current">
    <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-2.88 2.5 2.89 2.89 0 0 1-2.89-2.89 2.89 2.89 0 0 1 2.89-2.89c.28 0 .54.04.79.1V9.01a6.34 6.34 0 0 0-.79-.05 6.34 6.34 0 0 0-6.34 6.34 6.34 6.34 0 0 0 6.34 6.34 6.34 6.34 0 0 0 6.33-6.34V8.69a8.16 8.16 0 0 0 4.77 1.52V6.76a4.85 4.85 0 0 1-1-.07z"/>
  </svg>
)

const TiktokEmbedComponent: React.FC<NodeViewProps> = ({ node, updateAttributes, selected, editor, getPos }) => {
  const { t } = useTranslation()
  const site = t('editor.TiktokEmbed')
  const { url } = node.attrs
  const isEditable = editor.isEditable
  const isTouchDevice = window.matchMedia("(pointer: coarse)").matches
  const [isEditing, setIsEditing] = useState(!url)
  const [inputValue, setInputValue] = useState(url ?? '')
  const [error, setError] = useState<'invalid' | 'unresolved' | null>(null)
  const [resolving, setResolving] = useState(false)
  // Bumped to drop the answer of a lookup the user cancelled or edited away.
  const lookupRef = useRef(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (isEditing) {
      setTimeout(() => inputRef.current?.focus(), 0)
    }
  }, [isEditing])

  useEffect(() => {
    if (isEditing || !url || !containerRef.current) return
    const videoId = extractTiktokVideoId(url)
    if (!videoId) return

    const container = containerRef.current
    container.innerHTML = ''

    const blockquote = document.createElement('blockquote')
    blockquote.className = 'tiktok-embed'
    blockquote.setAttribute('cite', url)
    blockquote.setAttribute('data-video-id', videoId)
    blockquote.style.cssText = 'max-width:605px;min-width:325px;'
    const section = document.createElement('section')
    blockquote.appendChild(section)
    container.appendChild(blockquote)

    const existing = document.getElementById('tiktok-embed-js')
    if (existing) existing.remove()

    const script = document.createElement('script')
    script.id = 'tiktok-embed-js'
    script.src = 'https://www.tiktok.com/embed.js'
    script.async = true
    container.appendChild(script)

    return () => {
      container.innerHTML = ''
    }
  }, [url, isEditing])

  useEffect(() => () => { lookupRef.current++ }, [])

  const cancelLookup = () => {
    lookupRef.current++
    setResolving(false)
    setError(null)
  }

  const handleSubmit = async () => {
    if (resolving) return
    let postUrl = inputValue.trim()
    setError(null)
    if (isShareLink('tiktok', postUrl)) {
      const lookup = ++lookupRef.current
      setResolving(true)
      try {
        postUrl = await resolveShareLink(postUrl)
      } catch {
        if (lookup === lookupRef.current) {
          setResolving(false)
          setError('unresolved')
        }
        return
      }
      if (lookup !== lookupRef.current) return
      setResolving(false)
    }
    if (!isValidTiktokUrl(postUrl)) {
      setError('invalid')
      return
    }
    updateAttributes({ url: postUrl })
    setIsEditing(false)
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') handleSubmit()
    if (e.key === 'Escape' && url) {
      setInputValue(url)
      setIsEditing(false)
      cancelLookup()
    }
  }



  const nodeActions = [
    { label: t('editor.embed.editUrl'), icon: <Edit3 size={14} />, onClick: () => { setInputValue(url); setIsEditing(true) } },
  ]

  useDragMenu(getPos, () => nodeActions)

  if (isEditing || !url) {
    return (
      // Keyed: reusing the embed's elements would leave the site's own markup in the form.
      <NodeViewWrapper key="form" className="tiktok-embed-node select-none border dark:border-neutral-700 rounded p-3 bg-gray-100 dark:bg-neutral-800">
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-2 text-muted-foreground">
            <TiktokIcon />
            <span className="text-sm font-medium">{site}</span>
          </div>
          <div className="flex gap-2">
            <input
              ref={inputRef}
              type="text"
              className={`flex-1 min-w-0 px-3 py-2 text-sm rounded border ${error ? 'border-red-400 dark:border-red-500' : 'border-gray-300 dark:border-neutral-600'} bg-white dark:bg-neutral-900 text-gray-800 dark:text-gray-200 focus:outline-none focus:ring-1 focus:ring-primary`}
              placeholder={t('editor.embed.placeholder', { site })}
              value={inputValue}
              onChange={e => { setInputValue(e.target.value); cancelLookup() }}
              onKeyDown={handleKeyDown}
            />
            <button
              className="px-3 py-2 text-sm rounded bg-blue-600 hover:bg-blue-700 text-white transition-colors disabled:opacity-50"
              onClick={handleSubmit}
              disabled={!inputValue.trim() || resolving}
            >
              {resolving ? <LoaderCircle size={16} className="animate-spin" aria-label={t('editor.embed.resolving')} /> : t('editor.embed.submit')}
            </button>
            {url && (
              <button
                className="px-3 py-2 text-sm rounded border border-gray-300 dark:border-neutral-600 hover:bg-gray-100 dark:hover:bg-neutral-800 text-gray-700 dark:text-gray-300 transition-colors"
                onClick={() => { setInputValue(url); setIsEditing(false); cancelLookup() }}
              >
                {t('editor.embed.cancel')}
              </button>
            )}
          </div>
          {error === 'invalid' && <p className="text-xs text-red-500 dark:text-red-400">{t('editor.embed.invalid', { site })} {t('editor.embed.example', { url: 'https://www.tiktok.com/@username/video/1234567890' })}</p>}
          {error === 'unresolved' && <p className="text-xs text-red-500 dark:text-red-400">{t('editor.embed.unresolved')}</p>}
        </div>
      </NodeViewWrapper>
    )
  }

  return (
    <NodeViewWrapper>
      <div className="relative group">
        <div ref={containerRef} className={selected ? 'ring-2 ring-neutral-400 dark:ring-neutral-500 rounded' : ''} />
        {isTouchDevice && isEditable && (
          <NodeTouchMenu visible={selected} actions={nodeActions} />
        )}
      </div>
    </NodeViewWrapper>
  )
}

export default TiktokEmbedComponent
