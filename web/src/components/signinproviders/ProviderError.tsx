import { useTranslation } from "react-i18next"
import { useSearchParams } from "react-router-dom"
import { providerErrorMessage } from "./provider-error"

/** Why signing in with another service failed, when the server sent the browser back for that. */
const ProviderError = () => {
    const { t } = useTranslation()
    const [searchParams] = useSearchParams()
    const error = searchParams.get("error")
    if (!error) return null

    return (
        <p role="alert" className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-900/20 p-3 text-sm text-red-700 dark:text-red-300">
            {providerErrorMessage(t, error)}
        </p>
    )
}

export default ProviderError
