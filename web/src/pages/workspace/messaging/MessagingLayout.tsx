import { FC, ReactNode } from "react"
import { useTranslation } from "react-i18next"
import { ChevronDown, Hash } from "lucide-react"
import SectionPage from "@/components/sectionpage/SectionPage"

interface MessagingLayoutProps {
  /** The channel list column; below `lg` the title opens it as a sheet instead. */
  channelList: ReactNode
  onOpenChannelList: () => void
  /** Of the open channel; without one the title offers the channel list. */
  channelName?: string
  description?: string
  actions?: ReactNode
  children: ReactNode
}

/** The messaging page's frame: the section header, then the channel list beside the channel. */
const MessagingLayout: FC<MessagingLayoutProps> = ({ channelList, onOpenChannelList, channelName, description, actions, children }) => {
  const { t } = useTranslation()
  return (
    <SectionPage
      parents={[{ label: t("menu.messaging") }]}
      title={
        <span className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            aria-label={t("messaging.channels")}
            className="lg:hidden flex items-center gap-1 min-w-0"
            onClick={onOpenChannelList}
          >
            <Hash size={16} className="text-muted-foreground shrink-0" />
            <span className="truncate">{channelName ?? t("messaging.channels")}</span>
            <ChevronDown size={14} className="text-muted-foreground shrink-0" />
          </button>
          <span className="hidden lg:flex items-center gap-1 min-w-0">
            <Hash size={18} className="text-muted-foreground shrink-0" />
            <span className="truncate">{channelName ?? t("messaging.channels")}</span>
          </span>
          {description && <span className="hidden sm:inline text-sm font-normal text-muted-foreground truncate">{description}</span>}
        </span>
      }
      actions={actions}
      className="flex overflow-hidden p-0"
    >
      <div className="hidden lg:flex w-56 shrink-0 border-e border-neutral-200 dark:border-neutral-700 flex-col overflow-hidden">
        {channelList}
      </div>
      <div className="flex-1 flex flex-col min-w-0">
        {children}
      </div>
    </SectionPage>
  )
}

export default MessagingLayout
