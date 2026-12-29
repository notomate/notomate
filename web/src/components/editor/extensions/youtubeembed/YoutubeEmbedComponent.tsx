import { NodeViewProps, NodeViewWrapper } from "@/components/noteeditor/nodeView"
import { Youtube, Edit3 } from "lucide-react"
import { useState, useRef, useEffect } from "react"
import { useTranslation } from "react-i18next"
import { useDragMenu, NodeTouchMenu } from "@/components/editor/DragMenuContext"
import { extractYoutubeId } from "./youtubeUrl"

const YoutubeEmbedComponent: React.FC<NodeViewProps> = ({ node, updateAttributes, selected, editor, getPos }) => {
  const { t } = useTranslation()
  const site = t('editor.YoutubeEmbed')
  const { url } = node.attrs
  const videoId = url ? extractYoutubeId(url) : null
  const isEditable = editor.isEditable
  const isTouchDevice = window.matchMedia("(pointer: coarse)").matches
  const [isEditing, setIsEditing] = useState(!url)
  const [inputValue, setInputValue] = useState(url ?? '')
  const [error, setError] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (isEditing) {
      setTimeout(() => inputRef.current?.focus(), 0)
    }
  }, [isEditing])

  const handleSubmit = () => {
    const id = extractYoutubeId(inputValue.trim())
    if (!id) {
      setError(true)
      return
    }
    setError(false)
    updateAttributes({ url: inputValue.trim() })
    setIsEditing(false)
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') handleSubmit()
    if (e.key === 'Escape') {
      if (url) {
        setInputValue(url)
        setIsEditing(false)
        setError(false)
      }
    }
  }



  const nodeActions = [
    { label: t('editor.embed.editUrl'), icon: <Edit3 size={14} />, onClick: () => { setInputValue(url); setIsEditing(true) } },
  ]

  useDragMenu(getPos, () => nodeActions)

  if (isEditing || !videoId) {
    return (
      <NodeViewWrapper className="youtube-embed-node select-none border dark:border-neutral-700 rounded p-3 bg-gray-100 dark:bg-neutral-800">
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-2 text-muted-foreground">
            <Youtube size={18} />
            <span className="text-sm font-medium">{site}</span>
          </div>
          <div className="flex gap-2">
            <input
              ref={inputRef}
              type="text"
              className={`flex-1 min-w-0 px-3 py-2 text-sm rounded border ${error ? 'border-red-400 dark:border-red-500' : 'border-gray-300 dark:border-neutral-600'} bg-white dark:bg-neutral-900 text-gray-800 dark:text-gray-200 focus:outline-none focus:ring-1 focus:ring-primary`}
              placeholder={t('editor.embed.placeholder', { site })}
              value={inputValue}
              onChange={e => { setInputValue(e.target.value); setError(false) }}
              onKeyDown={handleKeyDown}
            />
            <button
              className="px-3 py-2 text-sm rounded bg-blue-600 hover:bg-blue-700 text-white transition-colors disabled:opacity-50"
              onClick={handleSubmit}
              disabled={!inputValue.trim()}
            >
              {t('editor.embed.submit')}
            </button>
            {url && (
              <button
                className="px-3 py-2 text-sm rounded border border-gray-300 dark:border-neutral-600 hover:bg-gray-100 dark:hover:bg-neutral-800 text-gray-700 dark:text-gray-300 transition-colors"
                onClick={() => { setInputValue(url); setIsEditing(false); setError(false) }}
              >
                {t('editor.embed.cancel')}
              </button>
            )}
          </div>
          {error && <p className="text-xs text-red-500 dark:text-red-400">{t('editor.embed.invalid', { site })}</p>}
        </div>
      </NodeViewWrapper>
    )
  }

  return (
    <NodeViewWrapper>
      <div className="relative group">
        <div className={`rounded overflow-hidden ${selected ? 'ring-2 ring-neutral-400 dark:ring-neutral-500' : ''}`}>
          <iframe
            className="w-full aspect-video"
            src={`https://www.youtube.com/embed/${videoId}`}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
            title="YouTube video"
          />
        </div>
        {isTouchDevice && isEditable && (
          <NodeTouchMenu visible={selected} actions={nodeActions} />
        )}
      </div>
    </NodeViewWrapper>
  )
}

export default YoutubeEmbedComponent
