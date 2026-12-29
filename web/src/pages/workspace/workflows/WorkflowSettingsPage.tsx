import { useTranslation } from "react-i18next"
import { useQuery } from "@tanstack/react-query"
import useCurrentWorkspaceId from "@/hooks/use-currentworkspace-id"
import { getWorkspaceMembers } from "@/api/workspace"
import { useCurrentUserStore } from "@/stores/current-user"
import Loader from "@/components/loader/Loader"
import SectionPage from "@/components/sectionpage/SectionPage"
import WorkflowVarsSecretsSection from "./WorkflowVarsSecretsSection"
import WorkflowFilesSection from "./WorkflowFilesSection"
import ConnectedRunnersSection from "./ConnectedRunnersSection"
import GitHubTokenSection from "./GitHubTokenSection"

// Dedicated settings page for workflow-wide configuration (variables,
// secrets, codebase files, connected runners) - previously lived in
// workspace Settings, split out here since it's specific to workflow
// authoring rather than the workspace as a whole.
const WorkflowSettingsPage = () => {
    const currentWorkspaceId = useCurrentWorkspaceId()
    const workflowsPath = `/workspaces/${currentWorkspaceId}/workflows`
    const { t } = useTranslation()
    const { user: currentUser } = useCurrentUserStore()

    const { data: members = [], isPending } = useQuery({
        queryKey: ['workspaceMembers', currentWorkspaceId],
        queryFn: () => getWorkspaceMembers(currentWorkspaceId),
        enabled: !!currentWorkspaceId
    })

    const currentMember = members.find(m => m.user_id === currentUser?.id)
    const isOwnerOrAdmin = currentMember?.role === 'owner' || currentMember?.role === 'admin'
    // Runners are instance-wide, so visibility follows the current user's
    // instance role rather than their role within this workspace.
    const isInstanceOwnerOrAdmin = currentUser?.role === 'owner' || currentUser?.role === 'admin'

    return (
        <SectionPage title={t("pages.workflows.settingsTitle")} parents={[{ label: t("pages.workflows.title"), to: workflowsPath }]}>
            <div className="max-w-3xl flex flex-col gap-4">
                {isPending ? (
                    <Loader />
                ) : isOwnerOrAdmin || isInstanceOwnerOrAdmin ? (
                    <>
                        {isOwnerOrAdmin && (
                            <>
                                <WorkflowVarsSecretsSection />
                                <WorkflowFilesSection />
                                <GitHubTokenSection />
                            </>
                        )}
                        <ConnectedRunnersSection />
                    </>
                ) : (
                    <p className="text-sm text-muted-foreground">{t("pages.workflows.settingsNoAccess")}</p>
                )}
            </div>
        </SectionPage>
    )
}

export default WorkflowSettingsPage
