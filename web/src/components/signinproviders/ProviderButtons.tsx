import { useMutation, useQuery } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { useSearchParams } from "react-router-dom"
import { listSignInProviders, startProviderSignIn } from "@/api/identity"
import { Button } from "@/components/ui/button"
import { toast } from "@/stores/toast"
import ProviderIcon from "./ProviderIcon"

/** Sign in, or up, with another service. Shows nothing when none is set up. */
const ProviderButtons = () => {
    const { t } = useTranslation()
    const [searchParams] = useSearchParams()
    const { data: providers = [] } = useQuery({ queryKey: ["signInProviders"], queryFn: listSignInProviders })

    const start = useMutation({
        mutationFn: (provider: string) => startProviderSignIn(provider, searchParams.get("next")),
        onSuccess: (url) => window.location.assign(url),
        onError: () => toast.error(t("signInProviders.errors.failed")),
    })

    if (providers.length === 0) return null

    return (
        <div className="space-y-3">
            <div className="flex items-center gap-3 text-xs text-muted-foreground">
                <span className="h-px flex-1 bg-neutral-200 dark:bg-neutral-800" />
                {t("signInProviders.or")}
                <span className="h-px flex-1 bg-neutral-200 dark:bg-neutral-800" />
            </div>
            {providers.map(({ id, name }) => (
                <Button
                    key={id}
                    type="button"
                    variant="outline"
                    size="lg"
                    className="w-full"
                    // Stays disabled while the browser is leaving.
                    disabled={start.isPending || start.isSuccess}
                    onClick={() => start.mutate(id)}
                >
                    <ProviderIcon provider={id} />
                    <span className="truncate">{t("signInProviders.continueWith", { provider: name })}</span>
                </Button>
            ))}
        </div>
    )
}

export default ProviderButtons
