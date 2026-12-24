import { useState } from "react"
import { useTranslation } from "react-i18next"
import { useQuery, useMutation } from "@tanstack/react-query"
import { Copy, Eye, EyeOff } from "lucide-react"
import { getRunners, deleteRunner, getRunnerRegistrationToken } from "@/api/runner"
import LoadError from "@/components/loaderror/LoadError"
import DeleteIconButton from "@/components/settings/DeleteIconButton"
import SettingsCard from "@/components/settings/SettingsCard"
import { Button } from "@/components/ui/button"
import { copyText } from "@/lib/clipboard"
import { requestErrorMessage } from "@/lib/request-error"
import { cn } from "@/lib/utils"
import { toast } from "@/stores/toast"

// Instance-level runner management; rendered only in the owner's System Settings tab.
const RunnersSection = () => {
    const { t, i18n } = useTranslation()
    const [showToken, setShowToken] = useState(false)

    const { data: runners = [], isPending, isError, refetch } = useQuery({
        queryKey: ['runners'],
        queryFn: getRunners,
    })

    const tokenQuery = useQuery({
        queryKey: ['runnerRegistrationToken'],
        queryFn: getRunnerRegistrationToken,
        enabled: showToken,
    })
    const token = tokenQuery.data?.registration_token

    const deleteMutation = useMutation({
        mutationFn: (id: string) => deleteRunner(id),
        onSuccess: () => {
            toast.success(t("pages.settings.runnerDeleted"))
            refetch()
        },
        onError: (error) => toast.error(requestErrorMessage(error, t("messages.settingsUpdateFailed"))),
    })

    const handleCopy = (text: string) => copyText(text).then(
        () => toast.success(t("messages.copied")),
        () => toast.error(t("messages.copyFailed")),
    )

    return (
        <SettingsCard
            title={t("pages.settings.runners")}
            description={t("pages.settings.runnersHint")}
            action={
                <Button variant="outline" aria-expanded={showToken} onClick={() => setShowToken(s => !s)}>
                    {showToken ? <EyeOff size={16} /> : <Eye size={16} />}
                    {t("pages.settings.registrationToken")}
                </Button>
            }
        >
            {showToken && (tokenQuery.isError ? (
                <LoadError onRetry={() => tokenQuery.refetch()} />
            ) : (
                <div className="flex items-center gap-2">
                    <div className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 font-mono text-sm break-all select-all">
                        {token ?? "..."}
                    </div>
                    <Button
                        size="icon"
                        variant="outline"
                        className="shrink-0"
                        disabled={!token}
                        onClick={() => token && handleCopy(token)}
                        title={t("actions.copy")}
                        aria-label={t("actions.copy")}
                    >
                        <Copy size={16} />
                    </Button>
                </div>
            ))}

            {isPending ? (
                <p className="text-sm text-muted-foreground">{t("common.loading")}</p>
            ) : isError ? (
                <LoadError onRetry={() => refetch()} />
            ) : runners.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t("pages.settings.noRunners")}</p>
            ) : (
                <div className="flex flex-col divide-y divide-neutral-200 dark:divide-neutral-700">
                    {runners.map(runner => (
                        <div key={runner.id} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
                            <span
                                className={cn("shrink-0 w-2 h-2 rounded-full", runner.status === 'online' ? "bg-green-500" : "bg-neutral-400")}
                                title={runner.status}
                            />
                            <div className="flex-1 min-w-0">
                                <div className="font-medium truncate">{runner.name}</div>
                                <div className="text-xs text-muted-foreground break-words">
                                    {runner.labels.join(", ")}
                                    {runner.last_online_at && ` · ${new Date(runner.last_online_at).toLocaleString(i18n.language)}`}
                                </div>
                            </div>
                            <DeleteIconButton
                                label={t("actions.delete")}
                                disabled={deleteMutation.isPending}
                                onClick={() => {
                                    if (confirm(`${runner.name}\n\n${t("pages.settings.deleteRunnerConfirm")}`)) deleteMutation.mutate(runner.id)
                                }}
                            />
                        </div>
                    ))}
                </div>
            )}
        </SettingsCard>
    )
}

export default RunnersSection
