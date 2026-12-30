import { ReactNode, useState } from "react"
import { useTranslation } from "react-i18next"

interface Props {
  /** The site's name, as shown on the button. */
  site: string
  icon: ReactNode
  url: string
  children: ReactNode
}

/** Holds back an embedded post, and with it every request to its site, until the reader asks for it. */
const ClickToLoad: React.FC<Props> = (props) => (
  // Keyed so another post has to be asked for again.
  <Gate key={props.url} {...props} />
)

const Gate: React.FC<Props> = ({ site, icon, url, children }) => {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  if (open) return <>{children}</>
  return (
    <button
      type="button"
      className="flex w-full max-w-[540px] flex-col items-center gap-1 rounded-lg border border-black/10 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-4 py-8 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-50 dark:hover:bg-neutral-800 transition-colors"
      onClick={e => {
        // Notes are also rendered inside clickable cards.
        e.preventDefault()
        e.stopPropagation()
        setOpen(true)
      }}
    >
      <span className="flex items-center gap-2 text-sm font-medium">
        {icon}
        {t('editor.embed.load', { site })}
      </span>
      <span className="max-w-full truncate text-xs text-muted-foreground">{url.replace(/^https?:\/\/(www\.)?/, '')}</span>
    </button>
  )
}

export default ClickToLoad
