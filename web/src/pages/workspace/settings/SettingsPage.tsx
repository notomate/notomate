import { FormEvent, useState } from "react"
import { useNavigate } from "react-router-dom"
import { useTranslation } from "react-i18next"
import { useMutation, useQuery } from "@tanstack/react-query"
import { deleteWorkspace, getWorkspaceMembers, updateWorkspace, workspaceExportUrl } from "@/api/workspace"
import SectionPage from "@/components/sectionpage/SectionPage"
import SettingsCard from "@/components/settings/SettingsCard"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import useCurrentWorkspaceId from "@/hooks/use-currentworkspace-id"
import useDocumentTitle from "@/hooks/use-document-title"
import { requestErrorMessage } from "@/lib/request-error"
import { useCurrentUserStore } from "@/stores/current-user"
import { toast } from "@/stores/toast"
import { useWorkspaceStore } from "@/stores/workspace"
import GoogleMapsSection from "./GoogleMapsSection"
import ImportSection from "./ImportSection"
import MembersSection from "./MembersSection"

const WorkspaceNameSection = ({ workspaceId, currentName }: { workspaceId: string; currentName: string }) => {
    const { t } = useTranslation()
    const { fetchWorkspaces } = useWorkspaceStore()
    const [name, setName] = useState(currentName)
    const trimmed = name.trim()

    const renameMutation = useMutation({
        mutationFn: () => updateWorkspace(workspaceId, { name: trimmed }),
        onSuccess: () => {
            toast.success(t("messages.settingsUpdated"))
            return fetchWorkspaces()
        },
        onError: (error) => toast.error(requestErrorMessage(error, t("messages.settingsUpdateFailed"))),
    })

    const handleSubmit = (e: FormEvent) => {
        e.preventDefault()
        if (trimmed && trimmed !== currentName) renameMutation.mutate()
    }

    return (
        <SettingsCard title={t("pages.settings.workspaceName")}>
            <form className="flex gap-2" onSubmit={handleSubmit}>
                <Input
                    className="flex-1 min-w-0"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    aria-label={t("pages.settings.workspaceName")}
                />
                <Button type="submit" className="shrink-0" disabled={renameMutation.isPending || !trimmed || trimmed === currentName}>
                    {t("actions.rename")}
                </Button>
            </form>
        </SettingsCard>
    )
}

const Settings = () => {
    const workspaceId = useCurrentWorkspaceId()
    const { t } = useTranslation()
    useDocumentTitle(t("menu.workspaceSettings"))
    const navigate = useNavigate()
    const { user } = useCurrentUserStore()
    const { workspaces, fetchWorkspaces } = useWorkspaceStore()
    const workspace = workspaces.find((w) => w.id === workspaceId)

    const membersQuery = useQuery({
        queryKey: ['workspaceMembers', workspaceId],
        queryFn: () => getWorkspaceMembers(workspaceId),
        enabled: !!workspaceId,
    })
    const currentRole = membersQuery.data?.find((m) => m.user_id === user?.id)?.role
    const isOwner = currentRole === 'owner'

    const deleteMutation = useMutation({
        mutationFn: () => deleteWorkspace(workspaceId),
        onSuccess: () => {
            navigate("/")
            return fetchWorkspaces()
        },
        onError: (error) => toast.error(requestErrorMessage(error, t("messages.settingsUpdateFailed"))),
    })

    const handleDelete = () => {
        if (confirm(`${workspace?.name ?? ""}\n\n${t("pages.settings.deleteThisWorkspaceMessage")}`)) deleteMutation.mutate()
    }

    return (
        <SectionPage title={t("menu.workspaceSettings")}>
            <div className="max-w-3xl flex flex-col gap-4">
                {isOwner && workspace && (
                    <WorkspaceNameSection key={workspaceId} workspaceId={workspaceId} currentName={workspace.name} />
                )}

                <MembersSection
                    workspaceId={workspaceId}
                    currentRole={currentRole}
                    members={membersQuery.data ?? []}
                    isPending={membersQuery.isPending}
                    isError={membersQuery.isError}
                    onRefetch={() => membersQuery.refetch()}
                />

                {(isOwner || currentRole === 'admin') && <GoogleMapsSection workspaceId={workspaceId} />}

                {workspace && (
                    <SettingsCard
                        title={t("export.title")}
                        description={t("export.description")}
                        action={
                            <Button asChild variant="outline">
                                <a href={workspaceExportUrl(workspaceId)} download>{t("export.download")}</a>
                            </Button>
                        }
                    />
                )}

                {workspace && <ImportSection key={`import-${workspaceId}`} workspaceId={workspaceId} />}

                {isOwner && (
                    <SettingsCard
                        danger
                        title={t("pages.settings.deleteThisWorkspace")}
                        action={
                            <Button
                                variant="outline"
                                className="border-red-300 dark:border-red-800 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20"
                                disabled={deleteMutation.isPending}
                                onClick={handleDelete}
                            >
                                {t("actions.delete")}
                            </Button>
                        }
                    />
                )}
            </div>
        </SectionPage>
    )
}

export default Settings
