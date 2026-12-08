import { RotateCw } from "lucide-react"
import { useTranslation } from "react-i18next"

interface LoadErrorProps {
    /** Defaults to a generic "could not load" message. */
    message?: string
    onRetry?: () => void
}

/** Shown in place of content that failed to load, so it doesn't look empty. */
const LoadError = ({ message, onRetry }: LoadErrorProps) => {
    const { t } = useTranslation()
    return (
        <div role="alert" className="flex flex-col items-center gap-3 px-4 py-12 text-center text-sm text-muted-foreground">
            <p>{message ?? t("messages.loadFailed")}</p>
            {onRetry && (
                <button
                    type="button"
                    onClick={onRetry}
                    className="inline-flex items-center gap-2 px-3 py-1.5 rounded-md border border-neutral-200 dark:border-neutral-700 text-gray-700 dark:text-gray-200 hover:bg-neutral-100 dark:hover:bg-neutral-800"
                >
                    <RotateCw size={14} />
                    {t("actions.retry")}
                </button>
            )}
        </div>
    )
}

export default LoadError
