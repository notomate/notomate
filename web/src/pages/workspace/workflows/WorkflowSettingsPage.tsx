import { Link } from "react-router-dom"
import { useTranslation } from "react-i18next"
import { useQuery } from "@tanstack/react-query"
import useCurrentWorkspaceId from "@/hooks/use-currentworkspace-id"
import { getWorkspaceMembers } from "@/api/workspace"
import { useCurrentUserStore } from "@/stores/current-user"
import Loader from "@/components/loader/Loader"
import OneColumn from "@/components/onecolumn/OneColumn"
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
        <OneColumn>
            <div className="w-full max-w-3xl p-4 lg:p-6 flex flex-col gap-4">
                <h1 className="flex gap-3 items-center min-w-0 text-lg lg:text-xl font-semibold">
                    <Link to=".." relative="path" className="hover:underline shrink-0">
                        {t("pages.workflows.title")}
                    </Link>
                    <span className="opacity-40 shrink-0">/</span>
                    <span className="truncate">{t("pages.workflows.settingsTitle")}</span>
                </h1>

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
        </OneColumn>
    )
}

export default WorkflowSettingsPage
