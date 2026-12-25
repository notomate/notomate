import { FormEvent, useState } from "react"
import { useTranslation } from "react-i18next"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { AlertTriangle, Copy, Plus } from "lucide-react"
import { APIKeyScope, createAPIKey, deleteAPIKey, listAPIKeys } from "@/api/apikey"
import { deleteOAuthGrant, listOAuthGrants } from "@/api/oauth"
import LoadError from "@/components/loaderror/LoadError"
import DeleteIconButton from "@/components/settings/DeleteIconButton"
import SettingsCard from "@/components/settings/SettingsCard"
import StatusBadge from "@/components/settings/StatusBadge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Modal } from "@/components/ui/modal"
import { SelectField } from "@/components/ui/select-field"
import { Skeleton } from "@/components/ui/skeleton"
import { copyText } from "@/lib/clipboard"
import { formatApiDate } from "@/lib/format-date"
import { toast } from "@/stores/toast"

// A full-access key has an empty scope, which a select option cannot hold.
const FULL_ACCESS_OPTION = "full"

const listClass = "flex flex-col divide-y divide-neutral-200 dark:divide-neutral-700"
const rowClass = "flex items-center gap-3 py-3 first:pt-0 last:pb-0"
const metaClass = "flex flex-wrap gap-x-4 gap-y-0.5 text-xs text-muted-foreground"

/** Mount it to open it, so a created key is never shown again once it closes. */
const CreateKeyDialog = ({ userId, onCreated, onClose }: { userId: string; onCreated: () => void; onClose: () => void }) => {
    const { t } = useTranslation()
    const [name, setName] = useState("")
    const [expiresAt, setExpiresAt] = useState("")
    const [scope, setScope] = useState<APIKeyScope>("mcp:read")

    const createMutation = useMutation({
        mutationFn: () => createAPIKey(userId, {
            name: name.trim(),
            scope,
            ...(expiresAt && { expires_at: new Date(expiresAt).toISOString() }),
        }),
        onSuccess: () => {
            toast.success(t("messages.apiKeyCreated"))
            onCreated()
        },
        onError: () => toast.error(t("messages.apiKeyCreateFailed")),
    })
    const createdKey = createMutation.data?.full_key

    const handleSubmit = (e: FormEvent) => {
        e.preventDefault()
        if (!name.trim()) {
            toast.error(t("messages.apiKeyNameRequired"))
            return
        }
        createMutation.mutate()
    }

    const handleCopy = (key: string) => copyText(key).then(
        () => toast.success(t("messages.copied")),
        () => toast.error(t("messages.copyFailed")),
    )

    return (
        <Modal open onOpenChange={(open) => { if (!open) onClose() }} title={t("pages.preferences.createNewKey")}>
            {createdKey ? (
                <div className="space-y-4">
                    <div className="flex gap-2 items-start rounded-xl border border-yellow-200 dark:border-yellow-800 bg-yellow-50 dark:bg-yellow-900/20 p-4 text-sm font-medium text-yellow-800 dark:text-yellow-200">
                        <AlertTriangle className="shrink-0 text-yellow-600 dark:text-yellow-400" size={20} />
                        {t("pages.preferences.saveKeyWarning")}
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="created-key">{t("pages.preferences.yourApiKey")}</Label>
                        <div className="flex gap-2">
                            <Input id="created-key" readOnly value={createdKey} onFocus={(e) => e.target.select()} className="font-mono" />
                            <Button
                                size="icon"
                                className="shrink-0"
                                onClick={() => handleCopy(createdKey)}
                                title={t("actions.copy")}
                                aria-label={t("actions.copy")}
                            >
                                <Copy size={16} />
                            </Button>
                        </div>
                    </div>
                    <Button variant="outline" className="w-full" onClick={onClose}>{t("pages.preferences.done")}</Button>
                </div>
            ) : (
                <form className="space-y-4" onSubmit={handleSubmit}>
                    <div className="space-y-2">
                        <Label htmlFor="key-name">{t("pages.preferences.keyName")}</Label>
                        <Input
                            id="key-name"
                            autoFocus
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            placeholder={t("pages.preferences.keyNamePlaceholder")}
                        />
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="key-expires">{t("pages.preferences.expirationDate")}</Label>
                        <Input id="key-expires" type="date" value={expiresAt} onChange={(e) => setExpiresAt(e.target.value)} />
                    </div>
                    <div className="space-y-2">
                        <Label>{t("pages.preferences.keyScope")}</Label>
                        <SelectField
                            value={scope || FULL_ACCESS_OPTION}
                            onChange={(value) => setScope(value === FULL_ACCESS_OPTION ? "" : value as APIKeyScope)}
                            aria-label={t("pages.preferences.keyScope")}
                            className="h-10 rounded-xl text-sm dark:bg-neutral-800"
                            options={[
                                { value: "mcp:read", label: t("pages.preferences.scopeMcpRead") },
                                { value: "mcp:write", label: t("pages.preferences.scopeMcpWrite") },
                                { value: FULL_ACCESS_OPTION, label: t("pages.preferences.scopeFull") },
                            ]}
                        />
                    </div>
                    <div className="flex gap-2">
                        <Button type="submit" className="flex-1" disabled={createMutation.isPending}>
                            {t("pages.preferences.createKey")}
                        </Button>
                        <Button type="button" variant="outline" onClick={onClose}>{t("actions.cancel")}</Button>
                    </div>
                </form>
            )}
        </Modal>
    )
}

const ApiKeysSection = ({ userId }: { userId: string }) => {
    const { t, i18n } = useTranslation()
    const queryClient = useQueryClient()
    const [showCreateDialog, setShowCreateDialog] = useState(false)

    const keysQuery = useQuery({ queryKey: ['apiKeys', userId], queryFn: () => listAPIKeys(userId) })
    const grantsQuery = useQuery({ queryKey: ['oauthGrants', userId], queryFn: () => listOAuthGrants(userId) })
    const refreshKeys = () => queryClient.invalidateQueries({ queryKey: ['apiKeys', userId] })

    const deleteKeyMutation = useMutation({
        mutationFn: (keyId: string) => deleteAPIKey(userId, keyId),
        onSuccess: () => {
            toast.success(t("messages.apiKeyDeleted"))
            refreshKeys()
        },
        onError: () => toast.error(t("messages.apiKeyDeleteFailed")),
    })

    const deleteGrantMutation = useMutation({
        mutationFn: (grantId: string) => deleteOAuthGrant(userId, grantId),
        onSuccess: () => {
            toast.success(t("messages.oauthGrantDeleted"))
            queryClient.invalidateQueries({ queryKey: ['oauthGrants', userId] })
        },
        onError: () => toast.error(t("messages.oauthGrantDeleteFailed")),
    })

    const scopeLabel = (scope: APIKeyScope) =>
        scope === "mcp:read" ? t("pages.preferences.scopeMcpRead")
            : scope === "mcp:write" ? t("pages.preferences.scopeMcpWrite")
                : t("pages.preferences.scopeFull")
    const formatDate = (date: string) => formatApiDate(date, i18n.language)
    const isExpired = (date: string) => !!date && new Date(date) < new Date()

    const keys = keysQuery.data ?? []
    const grants = grantsQuery.data ?? []

    return (
        <>
            <SettingsCard
                title={t("pages.preferences.apiKeys")}
                description={t("pages.preferences.apiKeyDescription")}
                action={
                    <Button onClick={() => setShowCreateDialog(true)}>
                        <Plus size={16} />
                        {t("pages.preferences.generateNewKey")}
                    </Button>
                }
            >
                {keysQuery.isPending ? (
                    <div className="space-y-3">
                        <Skeleton className="h-12 w-full" />
                        <Skeleton className="h-12 w-full" />
                    </div>
                ) : keysQuery.isError ? (
                    <LoadError message={t("messages.apiKeyLoadFailed")} onRetry={() => keysQuery.refetch()} />
                ) : keys.length === 0 ? (
                    <p className="py-6 text-center text-sm text-muted-foreground">{t("pages.preferences.noApiKeys")}</p>
                ) : (
                    <div className={listClass}>
                        {keys.map((key) => (
                            <div key={key.id} className={rowClass}>
                                <div className="flex-1 min-w-0 flex flex-col gap-1">
                                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                        <span className="min-w-0 font-medium text-heading break-words">{key.name}</span>
                                        <StatusBadge>{scopeLabel(key.scope)}</StatusBadge>
                                        {isExpired(key.expires_at) && (
                                            <StatusBadge tone="danger">{t("pages.preferences.expired")}</StatusBadge>
                                        )}
                                    </div>
                                    <div className={metaClass}>
                                        <span className="font-mono">{key.prefix}…</span>
                                        <span>{t("pages.preferences.created")}: {formatDate(key.created_at)}</span>
                                        {key.last_used_at && (
                                            <span>{t("pages.preferences.lastUsed")}: {formatDate(key.last_used_at)}</span>
                                        )}
                                        {key.expires_at && (
                                            <span>{t("pages.preferences.expires")}: {formatDate(key.expires_at)}</span>
                                        )}
                                    </div>
                                </div>
                                <DeleteIconButton
                                    label={t("actions.delete")}
                                    disabled={deleteKeyMutation.isPending}
                                    onClick={() => {
                                        if (confirm(`${key.name}\n\n${t("pages.preferences.deleteKeyConfirm")}`)) deleteKeyMutation.mutate(key.id)
                                    }}
                                />
                            </div>
                        ))}
                    </div>
                )}
            </SettingsCard>

            {grantsQuery.isError && (
                <SettingsCard title={t("pages.preferences.connectedApps")}>
                    <LoadError onRetry={() => grantsQuery.refetch()} />
                </SettingsCard>
            )}
            {grants.length > 0 && (
                <SettingsCard title={t("pages.preferences.connectedApps")}>
                    <div className={listClass}>
                        {grants.map((grant) => (
                            <div key={grant.id} className={rowClass}>
                                <div className="flex-1 min-w-0 flex flex-col gap-1">
                                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                        <span className="min-w-0 font-medium text-heading break-words">{grant.client_name}</span>
                                        <StatusBadge>{scopeLabel(grant.scope)}</StatusBadge>
                                    </div>
                                    <div className={metaClass}>
                                        <span>{t("pages.preferences.created")}: {formatDate(grant.created_at)}</span>
                                        {grant.last_used_at && (
                                            <span>{t("pages.preferences.lastUsed")}: {formatDate(grant.last_used_at)}</span>
                                        )}
                                    </div>
                                </div>
                                <DeleteIconButton
                                    label={t("pages.preferences.disconnect")}
                                    disabled={deleteGrantMutation.isPending}
                                    onClick={() => {
                                        if (confirm(t("pages.preferences.disconnectConfirm", { name: grant.client_name, interpolation: { escapeValue: false } }))) {
                                            deleteGrantMutation.mutate(grant.id)
                                        }
                                    }}
                                />
                            </div>
                        ))}
                    </div>
                </SettingsCard>
            )}

            {showCreateDialog && (
                <CreateKeyDialog userId={userId} onCreated={refreshKeys} onClose={() => setShowCreateDialog(false)} />
            )}
        </>
    )
}

export default ApiKeysSection
