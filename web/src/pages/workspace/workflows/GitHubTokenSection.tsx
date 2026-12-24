import { useState } from "react"
import { isAxiosError } from "axios"
import { useTranslation } from "react-i18next"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Loader, Trash2 } from "lucide-react"
import useCurrentWorkspaceId from "@/hooks/use-currentworkspace-id"
import { deleteGitHubIntegration, getGitHubIntegration, githubIntegrationKey, updateGitHubIntegration } from "@/api/actionMarketplace"
import SettingsCard from "@/components/settings/SettingsCard"
import StatusBadge from "@/components/settings/StatusBadge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { toast } from "@/stores/toast"

const errorMessage = (error: unknown) => {
    const data = isAxiosError<{ message?: string }>(error) ? error.response?.data : undefined
    return data?.message || (error instanceof Error ? error.message : "Request failed")
}

// Workspace GitHub token for private action repositories. Write-only: the API
// reports whether one is set but never returns it.
const GitHubTokenSection = () => {
    const workspaceId = useCurrentWorkspaceId()
    const { t } = useTranslation()
    const queryClient = useQueryClient()
    const [token, setToken] = useState("")

    const { data: status } = useQuery({
        queryKey: githubIntegrationKey(workspaceId),
        queryFn: () => getGitHubIntegration(workspaceId),
        enabled: !!workspaceId,
    })
    const invalidate = () => queryClient.invalidateQueries({ queryKey: githubIntegrationKey(workspaceId) })

    const saveMutation = useMutation({
        mutationFn: () => updateGitHubIntegration(workspaceId, token.trim()),
        onSuccess: () => {
            toast.success(t("pages.workflows.githubToken.saved"))
            setToken("")
            invalidate()
        },
        onError: error => toast.error(errorMessage(error)),
    })

    const deleteMutation = useMutation({
        mutationFn: () => deleteGitHubIntegration(workspaceId),
        onSuccess: () => {
            toast.success(t("pages.workflows.githubToken.removed"))
            invalidate()
        },
        onError: error => toast.error(errorMessage(error)),
    })

    const configured = !!status?.configured

    return (
        <SettingsCard
            title={t("pages.workflows.githubToken.title")}
            description={t("pages.workflows.githubToken.hint")}
            action={
                <StatusBadge tone={configured ? "success" : "neutral"}>
                    {configured ? t("pages.workflows.githubToken.configured") : t("pages.workflows.githubToken.notConfigured")}
                </StatusBadge>
            }
        >
            <form className="flex gap-2 items-center" onSubmit={e => { e.preventDefault(); if (token.trim()) saveMutation.mutate() }}>
                <Input
                    type="password"
                    autoComplete="off"
                    className="flex-1 min-w-0"
                    placeholder={configured ? t("pages.workflows.githubToken.replacePlaceholder") : "github_pat_..."}
                    aria-label={t("pages.workflows.githubToken.title")}
                    value={token}
                    onChange={e => setToken(e.target.value)}
                />
                {configured && (
                    <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        onClick={() => { if (confirm(t("pages.workflows.githubToken.removeConfirm"))) deleteMutation.mutate() }}
                        disabled={deleteMutation.isPending}
                        aria-label={t("actions.delete")}
                        title={t("actions.delete")}
                        className="shrink-0 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20"
                    >
                        <Trash2 size={16} />
                    </Button>
                )}
                <Button
                    type="submit"
                    disabled={saveMutation.isPending || !token.trim()}
                    className="shrink-0"
                >
                    {saveMutation.isPending ? <Loader size={16} className="animate-spin" /> : t("actions.save")}
                </Button>
            </form>
        </SettingsCard>
    )
}

export default GitHubTokenSection
