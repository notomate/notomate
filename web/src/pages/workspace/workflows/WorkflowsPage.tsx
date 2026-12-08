import { useTranslation } from "react-i18next"
import useDocumentTitle from "@/hooks/use-document-title"
import { Link, useNavigate } from "react-router-dom"
import { useQuery, useMutation } from "@tanstack/react-query"
import { Plus, Workflow as WorkflowIcon, History, Settings, Store } from "lucide-react"
import useCurrentWorkspaceId from "@/hooks/use-currentworkspace-id"
import { getWorkflows, updateWorkflowEnabled, WorkflowData } from "@/api/workflow"
import { getWorkspaceMembers } from "@/api/workspace"
import { useCurrentUserStore } from "@/stores/current-user"
import { toast } from "@/stores/toast"
import OneColumn from "@/components/onecolumn/OneColumn"

const WorkflowsPage = () => {
    const currentWorkspaceId = useCurrentWorkspaceId()
    const { t } = useTranslation()
    useDocumentTitle(t("menu.workflows"))
    const navigate = useNavigate()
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

    return <OneColumn>
        <div className="w-full px-4 xl:px-4">
            <div className="flex flex-col min-h-screen">
                <div className="py-2.5 flex items-center justify-between gap-2">
                    <div className="flex gap-3 items-center sm:text-xl font-semibold h-10 min-w-0">
                        <span className="truncate">{t("pages.workflows.title")}</span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                        <Link
                            to="marketplace"
                            title={t("pages.workflows.marketplace.title")}
                            className="shrink-0 p-2 sm:px-3 flex gap-2 items-center whitespace-nowrap text-muted-foreground dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded"
                        >
                            <Store size={16} />
                            <span className="hidden sm:inline">{t("pages.workflows.marketplace.title")}</span>
                        </Link>
                        {isOwnerOrAdmin && (
                            <>
                                <Link
                                    to="settings"
                                    title={t("pages.workflows.settingsTitle")}
                                    className="shrink-0 p-2 sm:px-3 flex gap-2 items-center whitespace-nowrap text-muted-foreground dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded"
                                >
                                    <Settings size={16} />
                                    <span className="hidden sm:inline">{t("pages.workflows.settingsTitle")}</span>
                                </Link>
                                <button
                                    onClick={() => navigate("new")}
                                    title={t("pages.workflows.newWorkflow")}
                                    className="shrink-0 p-2 sm:px-3 flex gap-2 items-center whitespace-nowrap text-muted-foreground dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded"
                                >
                                    <Plus size={16} />
                                    <span className="hidden sm:inline">{t("pages.workflows.newWorkflow")}</span>
                                </button>
                            </>
                        )}
                    </div>
                </div>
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
            </div>
        </div>
    </OneColumn>
}

export default WorkflowsPage
