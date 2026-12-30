import { isAxiosError } from "axios"
import { useEffect } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { useSearchParams } from "react-router-dom"
import { deleteIdentity, listIdentities, listSignInProviders, startLinkIdentity } from "@/api/identity"
import LoadError from "@/components/loaderror/LoadError"
import DeleteIconButton from "@/components/settings/DeleteIconButton"
import SettingsCard from "@/components/settings/SettingsCard"
import ProviderIcon from "@/components/signinproviders/ProviderIcon"
import { providerErrorMessage } from "@/components/signinproviders/provider-error"
import { Button } from "@/components/ui/button"
import { formatApiDate } from "@/lib/format-date"
import { toast } from "@/stores/toast"

/** The accounts at other services that sign the user in. Hidden when there are none to add or remove. */
const LinkedAccountsCard = ({ userId }: { userId: string }) => {
    const { t, i18n } = useTranslation()
    const queryClient = useQueryClient()
    const [searchParams, setSearchParams] = useSearchParams()
    const { data: providers = [] } = useQuery({ queryKey: ["signInProviders"], queryFn: listSignInProviders })
    const identitiesQuery = useQuery({ queryKey: ["identities", userId], queryFn: () => listIdentities(userId) })
    const identities = identitiesQuery.data?.identities ?? []

    // The server sends the browser back here with how the linking went.
    const linked = searchParams.get("linked")
    const error = searchParams.get("error")
    useEffect(() => {
        if (!linked && !error) return
        if (linked) toast.success(t("signInProviders.linked", { provider: linked }))
        else if (error) toast.error(providerErrorMessage(t, error))
        setSearchParams({}, { replace: true })
    }, [linked, error, setSearchParams, t])

    const link = useMutation({
        mutationFn: (provider: string) => startLinkIdentity(userId, provider),
        onSuccess: (url) => window.location.assign(url),
        onError: () => toast.error(t("signInProviders.errors.failed")),
    })
    const unlink = useMutation({
        mutationFn: (identityId: string) => deleteIdentity(userId, identityId),
        onSuccess: () => {
            toast.success(t("signInProviders.unlinked"))
            return queryClient.invalidateQueries({ queryKey: ["identities", userId] })
        },
        onError: (err) => toast.error(
            isAxiosError(err) && err.response?.status === 409
                ? t("signInProviders.lastWayIn")
                : t("signInProviders.unlinkFailed"),
        ),
    })

    if (providers.length === 0 && identities.length === 0) return null

    return (
        <SettingsCard title={t("signInProviders.title")} description={t("signInProviders.description")}>
            {identitiesQuery.isError ? (
                <LoadError onRetry={() => identitiesQuery.refetch()} />
            ) : identities.length > 0 && (
                <ul className="flex flex-col divide-y divide-neutral-200 dark:divide-neutral-700">
                    {identities.map((identity) => (
                        <li key={identity.id} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
                            <ProviderIcon provider={identity.provider} />
                            <div className="flex-1 min-w-0">
                                <div className="text-sm font-medium text-heading break-words">{identity.label}</div>
                                <div className="text-xs text-muted-foreground break-words">
                                    {identity.provider_name} · {formatApiDate(identity.created_at, i18n.language)}
                                </div>
                            </div>
                            <DeleteIconButton
                                label={t("signInProviders.unlink", { account: identity.label })}
                                disabled={unlink.isPending}
                                onClick={() => {
                                    if (confirm(t("signInProviders.unlinkConfirm", { provider: identity.provider_name, account: identity.label }))) {
                                        unlink.mutate(identity.id)
                                    }
                                }}
                            />
                        </li>
                    ))}
                </ul>
            )}
            {providers.length > 0 && (
                <div className="flex flex-wrap gap-2">
                    {providers.map(({ id, name }) => (
                        <Button
                            key={id}
                            size="sm"
                            variant="outline"
                            className="max-w-full"
                            disabled={link.isPending || link.isSuccess}
                            onClick={() => link.mutate(id)}
                        >
                            <ProviderIcon provider={id} size={16} />
                            <span className="truncate">{t("signInProviders.link", { provider: name })}</span>
                        </Button>
                    ))}
                </div>
            )}
        </SettingsCard>
    )
}

export default LinkedAccountsCard
