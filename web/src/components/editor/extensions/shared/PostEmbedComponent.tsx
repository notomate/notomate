import { NodeViewProps, NodeViewWrapper } from "@/components/noteeditor/nodeView"
import { Edit3, LoaderCircle } from "lucide-react"
import { ReactNode, useState, useRef, useEffect } from "react"
import { useTranslation } from "react-i18next"
import { useDragMenu, NodeTouchMenu } from "@/components/editor/DragMenuContext"
import { isShareLink, resolveShareLink } from "@/api/shareLink"

interface Props extends NodeViewProps {
  /** The site's name. */
  site: string
  icon: ReactNode
  exampleUrl: string
  /** The site whose share links to look up, if it has them. */
  shareSite?: Parameters<typeof isShareLink>[0]
  /** The clean URL of the post behind a link, or null if the link is not to a post. */
  postUrl: (link: string) => string | null
  /** Shows the post, given its URL. */
  children: (url: string) => ReactNode
}

/** An embed block for a post: a field for its link, and then the post. */
const PostEmbedComponent: React.FC<Props> = ({ node, updateAttributes, selected, editor, getPos, site, icon, exampleUrl, shareSite, postUrl, children }) => {
  const { t } = useTranslation()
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

  useEffect(() => {
    if (isEditing) {
      setTimeout(() => inputRef.current?.focus(), 0)
    }
  }, [isEditing])

  useEffect(() => () => { lookupRef.current++ }, [])

  const cancelLookup = () => {
    lookupRef.current++
    setResolving(false)
    setError(null)
  }

  const handleSubmit = async () => {
    if (resolving) return
    let link = inputValue.trim()
    setError(null)
    if (shareSite && isShareLink(shareSite, link)) {
      const lookup = ++lookupRef.current
      setResolving(true)
      try {
        link = await resolveShareLink(link)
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
    const post = postUrl(link)
    if (!post) {
      setError('invalid')
      return
    }
    updateAttributes({ url: post })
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

  if (isEditing || !url || !postUrl(url)) {
    return (
      <NodeViewWrapper className="select-none border dark:border-neutral-700 rounded p-3 bg-gray-100 dark:bg-neutral-800">
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-2 text-muted-foreground">
            {icon}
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
          {error === 'invalid' && <p className="text-xs text-red-500 dark:text-red-400">{t('editor.embed.invalid', { site })} {t('editor.embed.example', { url: exampleUrl })}</p>}
          {error === 'unresolved' && <p className="text-xs text-red-500 dark:text-red-400">{t('editor.embed.unresolved')}</p>}
        </div>
      </NodeViewWrapper>
    )
  }

  return (
    <NodeViewWrapper>
      <div className="relative group">
        <div className={selected ? 'max-w-[550px] ring-2 ring-neutral-400 dark:ring-neutral-500 rounded' : ''}>
          {children(url)}
        </div>
        {isTouchDevice && isEditable && (
          <NodeTouchMenu visible={selected} actions={nodeActions} />
        )}
      </div>
    </NodeViewWrapper>
  )
}

export default PostEmbedComponent
