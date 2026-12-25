import { FC } from "react"
import { CloudOff } from "lucide-react"
import { Popover } from "radix-ui"
import { useTranslation } from "react-i18next"

interface Props {
    offline: boolean
}

/** Icon shown while the note is disconnected; a click or tap explains what that means. */
const OfflineIndicator: FC<Props> = ({ offline }) => {
    const { t } = useTranslation()
    const message = t("messages.noteOffline")

    return (
        <>
            {/* Always mounted, so screen readers announce the text when it appears. */}
            <span role="status" className="sr-only">{offline && message}</span>
            {offline && (
                <Popover.Root>
                    <Popover.Trigger asChild>
                        <button
                            className="p-2 rounded text-amber-600 dark:text-amber-400 hover:bg-gray-100 dark:hover:bg-neutral-800"
                            title={message}
                            aria-label={message}
                        >
                            <CloudOff size={16} />
                        </button>
                    </Popover.Trigger>
                    <Popover.Portal>
                        <Popover.Content
                            side="bottom"
                            align="end"
                            sideOffset={4}
                            collisionPadding={12}
                            className="z-popover w-64 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-neutral-900 dark:text-neutral-100 px-3 py-2 text-sm shadow-lg outline-none"
                        >
                            {message}
                        </Popover.Content>
                    </Popover.Portal>
                </Popover.Root>
            )}
        </>
    )
}

export default OfflineIndicator
