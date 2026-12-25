import { FormEvent, useState } from "react"
import { useTranslation } from "react-i18next"
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import { Plus, Loader } from "lucide-react"
import useCurrentWorkspaceId from "@/hooks/use-currentworkspace-id"
import {
    getWorkflowVars, createWorkflowVar, deleteWorkflowVar,
    getWorkflowSecrets, createWorkflowSecret, deleteWorkflowSecret,
    WorkflowVarData, WorkflowSecretData,
} from "@/api/workflow"
import DeleteIconButton from "@/components/settings/DeleteIconButton"
import SettingsCard from "@/components/settings/SettingsCard"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { requestErrorMessage } from "@/lib/request-error"
import { toast } from "@/stores/toast"

const KEY_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*$/

// Shared add-row form for both vars and secrets: a key + value pair with
// client-side key-format validation mirroring the backend's regex.
const AddEntryForm = ({
    keyPlaceholder, valuePlaceholder, isPending, onSubmit, onCancel,
}: {
    keyPlaceholder: string
    valuePlaceholder: string
    isPending: boolean
    onSubmit: (key: string, value: string) => void
    onCancel: () => void
}) => {
    const { t } = useTranslation()
    const [key, setKey] = useState("")
    const [value, setValue] = useState("")
    const [error, setError] = useState("")

    const handleSubmit = (e: FormEvent) => {
        e.preventDefault()
        if (!key || !value) return
        if (!KEY_PATTERN.test(key)) {
            setError(t("pages.settings.invalidKeyFormat"))
            return
        }
        setError("")
        onSubmit(key, value)
    }

    return (
        <form onSubmit={handleSubmit} className="flex flex-col gap-2 p-3 bg-neutral-100 dark:bg-neutral-900 rounded-xl">
            <div className="flex gap-2 flex-wrap">
                <Input
                    className="flex-1 basis-36 w-auto min-w-0 font-mono"
                    placeholder={keyPlaceholder}
                    value={key}
                    onChange={e => setKey(e.target.value)}
                    autoFocus
                />
                <Input
                    className="flex-1 basis-36 w-auto min-w-0 font-mono"
                    placeholder={valuePlaceholder}
                    value={value}
                    onChange={e => setValue(e.target.value)}
                />
            </div>
            {error && <div className="text-xs text-red-500 dark:text-red-400">{error}</div>}
            <div className="flex gap-2 justify-end">
                <Button type="button" variant="ghost" onClick={onCancel}>
                    {t("actions.cancel")}
                </Button>
                <Button type="submit" disabled={isPending || !key || !value}>
                    {isPending && <Loader size={14} className="animate-spin" />}
                    {t("actions.add")}
                </Button>
            </div>
        </form>
    )
}

const WorkflowVarsSecretsSection = () => {
    const { t } = useTranslation()
    const currentWorkspaceId = useCurrentWorkspaceId()
    const queryClient = useQueryClient()
    const [showAddVar, setShowAddVar] = useState(false)
    const [showAddSecret, setShowAddSecret] = useState(false)

    const { data: vars = [] } = useQuery({
        queryKey: ['workflowVars', currentWorkspaceId],
        queryFn: () => getWorkflowVars(currentWorkspaceId),
        enabled: !!currentWorkspaceId,
    })

    const { data: secrets = [] } = useQuery({
        queryKey: ['workflowSecrets', currentWorkspaceId],
        queryFn: () => getWorkflowSecrets(currentWorkspaceId),
        enabled: !!currentWorkspaceId,
    })

    const handleError = (error: unknown) => {
        toast.error(requestErrorMessage(error, t("messages.settingsUpdateFailed")))
    }

    const createVarMutation = useMutation({
        mutationFn: (data: { key: string; value: string }) => createWorkflowVar(currentWorkspaceId, data),
        onSuccess: () => {
            setShowAddVar(false)
            queryClient.invalidateQueries({ queryKey: ['workflowVars', currentWorkspaceId] })
        },
        onError: handleError,
    })

    const deleteVarMutation = useMutation({
        mutationFn: (key: string) => deleteWorkflowVar(currentWorkspaceId, key),
        onSuccess: () => {
            toast.success(t("pages.settings.varDeleted"))
            queryClient.invalidateQueries({ queryKey: ['workflowVars', currentWorkspaceId] })
        },
        onError: handleError,
    })

    const createSecretMutation = useMutation({
        mutationFn: (data: { key: string; value: string }) => createWorkflowSecret(currentWorkspaceId, data),
        onSuccess: () => {
            setShowAddSecret(false)
            queryClient.invalidateQueries({ queryKey: ['workflowSecrets', currentWorkspaceId] })
        },
        onError: handleError,
    })

    const deleteSecretMutation = useMutation({
        mutationFn: (key: string) => deleteWorkflowSecret(currentWorkspaceId, key),
        onSuccess: () => {
            toast.success(t("pages.settings.secretDeleted"))
            queryClient.invalidateQueries({ queryKey: ['workflowSecrets', currentWorkspaceId] })
        },
        onError: handleError,
    })

    return (
        <>
            <SettingsCard
                title={t("pages.settings.workflowVars")}
                description={t("pages.settings.workflowVarsHint")}
                action={!showAddVar && (
                    <Button variant="outline" onClick={() => setShowAddVar(true)}>
                        <Plus size={16} />
                        {t("pages.settings.addVariable")}
                    </Button>
                )}
            >
                {showAddVar && (
                    <AddEntryForm
                        keyPlaceholder={t("pages.settings.keyPlaceholder")}
                        valuePlaceholder={t("pages.settings.valuePlaceholder")}
                        isPending={createVarMutation.isPending}
                        onSubmit={(key, value) => createVarMutation.mutate({ key, value })}
                        onCancel={() => setShowAddVar(false)}
                    />
                )}

                {vars.length === 0 ? (
                    <div className="text-sm text-muted-foreground">
                        {t("pages.settings.noVars")}
                    </div>
                ) : (
                    <div className="flex flex-col divide-y divide-neutral-200 dark:divide-neutral-700">
                        {vars.map((v: WorkflowVarData) => (
                            <div key={v.id} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
                                <div className="flex-1 min-w-0">
                                    <div className="font-medium font-mono truncate">{v.key}</div>
                                    <div className="text-xs text-muted-foreground truncate font-mono">
                                        {v.value}
                                    </div>
                                </div>
                                <DeleteIconButton
                                    label={t("actions.delete")}
                                    disabled={deleteVarMutation.isPending}
                                    onClick={() => {
                                        if (confirm(`${v.key}\n\n${t("pages.settings.deleteVarConfirm")}`)) deleteVarMutation.mutate(v.key)
                                    }}
                                />
                            </div>
                        ))}
                    </div>
                )}
            </SettingsCard>

            <SettingsCard
                title={t("pages.settings.workflowSecrets")}
                description={t("pages.settings.workflowSecretsHint")}
                action={!showAddSecret && (
                    <Button variant="outline" onClick={() => setShowAddSecret(true)}>
                        <Plus size={16} />
                        {t("pages.settings.addSecret")}
                    </Button>
                )}
            >
                {showAddSecret && (
                    <AddEntryForm
                        keyPlaceholder={t("pages.settings.keyPlaceholder")}
                        valuePlaceholder={t("pages.settings.valuePlaceholder")}
                        isPending={createSecretMutation.isPending}
                        onSubmit={(key, value) => createSecretMutation.mutate({ key, value })}
                        onCancel={() => setShowAddSecret(false)}
                    />
                )}

                {secrets.length === 0 ? (
                    <div className="text-sm text-muted-foreground">
                        {t("pages.settings.noSecrets")}
                    </div>
                ) : (
                    <div className="flex flex-col divide-y divide-neutral-200 dark:divide-neutral-700">
                        {secrets.map((s: WorkflowSecretData) => (
                            <div key={s.id} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
                                <div className="flex-1 min-w-0">
                                    <div className="font-medium font-mono truncate">{s.key}</div>
                                    <div className="text-xs text-muted-foreground truncate font-mono">
                                        &bull;&bull;&bull;&bull;&bull;&bull;&bull;&bull;
                                    </div>
                                </div>
                                <DeleteIconButton
                                    label={t("actions.delete")}
                                    disabled={deleteSecretMutation.isPending}
                                    onClick={() => {
                                        if (confirm(`${s.key}\n\n${t("pages.settings.deleteSecretConfirm")}`)) deleteSecretMutation.mutate(s.key)
                                    }}
                                />
                            </div>
                        ))}
                    </div>
                )}
            </SettingsCard>
        </>
    )
}

export default WorkflowVarsSecretsSection
