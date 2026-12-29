import { useTranslation } from "react-i18next"
import useDocumentTitle from "@/hooks/use-document-title"
import { Link } from "react-router-dom"
import { useQuery, useMutation } from "@tanstack/react-query"
import { Plus, Workflow as WorkflowIcon, History, Settings, Store } from "lucide-react"
import useCurrentWorkspaceId from "@/hooks/use-currentworkspace-id"
import { getWorkflows, updateWorkflowEnabled, WorkflowData } from "@/api/workflow"
import { getWorkspaceMembers } from "@/api/workspace"
import { useCurrentUserStore } from "@/stores/current-user"
import { toast } from "@/stores/toast"
import SectionPage from "@/components/sectionpage/SectionPage"
import HeaderAction from "@/components/sectionpage/HeaderAction"

const WorkflowsPage = () => {
    const currentWorkspaceId = useCurrentWorkspaceId()
    const { t } = useTranslation()
    useDocumentTitle(t("menu.workflows"))
    const { user: currentUser } = useCurrentUserStore()

    const { data: workflows = [], refetch } = useQuery({
        queryKey: ['workflows', currentWorkspaceId],
        queryFn: () => getWorkflows(currentWorkspaceId),
        enabled: !!currentWorkspaceId
    })

    const { data: members = [] } = useQuery({
        queryKey: ['workspaceMembers', currentWorkspaceId],
        queryFn: () => getWorkspaceMembers(currentWorkspaceId),
        enabled: !!currentWorkspaceId
    })
    const currentMember = members.find(m => m.user_id === currentUser?.id)
    const isOwnerOrAdmin = currentMember?.role === 'owner' || currentMember?.role === 'admin'

    const toggleEnabledMutation = useMutation({
        mutationFn: (wf: WorkflowData) => updateWorkflowEnabled(currentWorkspaceId, wf.id, !wf.enabled),
        onSuccess: () => refetch(),
        onError: (error: any) => {
            toast.error(error?.response?.data?.message || error?.message || "Failed to update workflow")
        }
    })

    return <SectionPage
        title={t("pages.workflows.title")}
        actions={
            <>
                <HeaderAction icon={Store} label={t("pages.workflows.marketplace.title")} to="marketplace" />
                {isOwnerOrAdmin && (
                    <>
                        <HeaderAction icon={Settings} label={t("pages.workflows.settingsTitle")} to="settings" />
                        <HeaderAction icon={Plus} label={t("pages.workflows.newWorkflow")} to="new" />
                    </>
                )}
            </>
        }
    >
        <div className="bg-white dark:bg-neutral-800 rounded shadow-sm w-full max-w-3xl">
            {workflows.length === 0 ? (
                <div className="p-8 text-center text-sm text-muted-foreground">
                    {t("pages.workflows.noWorkflows")}
                </div>
            ) : (
                <div className="divide-y divide-neutral-100 dark:divide-neutral-700">
                    {workflows.map(wf => (
                        <div key={wf.id} className="flex items-center gap-3 p-4">
                            <WorkflowIcon size={18} className="shrink-0 opacity-50" />
                            <div className="flex-1 min-w-0">
                                <Link to={wf.id} className="font-medium hover:underline truncate block">
                                    {wf.name}
                                </Link>
                                <div className="text-xs text-muted-foreground">
                                    {wf.enabled ? t("pages.workflows.enabled") : t("pages.workflows.disabled")}
                                </div>
                            </div>
                            <Link
                                to={`${wf.id}/runs`}
                                title={t("pages.workflows.runs")}
                                className="shrink-0 p-2 flex gap-1.5 items-center whitespace-nowrap text-sm text-muted-foreground dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded"
                            >
                                <History size={15} />
                                <span className="hidden sm:inline">{t("pages.workflows.runs")}</span>
                            </Link>
                            {isOwnerOrAdmin && (
                                <button
                                    role="switch"
                                    aria-checked={wf.enabled}
                                    onClick={() => toggleEnabledMutation.mutate(wf)}
                                    disabled={toggleEnabledMutation.isPending}
                                    className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${wf.enabled ? "bg-blue-500" : "bg-neutral-300 dark:bg-neutral-600"}`}
                                >
                                    <span className={`inline-block h-4 w-4 rounded-full bg-white transition-transform ${wf.enabled ? "translate-x-4.5" : "translate-x-0.5"}`} />
                                </button>
                            )}
                        </div>
                    ))}
                </div>
            )}
        </div>
    </SectionPage>
}

export default WorkflowsPage
