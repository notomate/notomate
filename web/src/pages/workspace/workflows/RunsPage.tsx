import { useTranslation } from "react-i18next"
import { Link, useParams } from "react-router-dom"
import { useQuery } from "@tanstack/react-query"
import useCurrentWorkspaceId from "@/hooks/use-currentworkspace-id"
import { getWorkflow, getWorkflowRuns } from "@/api/workflow"
import SectionPage from "@/components/sectionpage/SectionPage"
import StatusBadge from "./StatusBadge"

const RunsPage = () => {
    const currentWorkspaceId = useCurrentWorkspaceId()
    const workflowsPath = `/workspaces/${currentWorkspaceId}/workflows`
    const { workflowId } = useParams()
    const { t } = useTranslation()

    const { data: workflow } = useQuery({
        queryKey: ['workflow', currentWorkspaceId, workflowId],
        queryFn: () => getWorkflow(currentWorkspaceId, workflowId!),
        enabled: !!currentWorkspaceId && !!workflowId
    })

    const { data: runs = [] } = useQuery({
        queryKey: ['workflowRuns', currentWorkspaceId, workflowId],
        queryFn: () => getWorkflowRuns(currentWorkspaceId, workflowId!),
        enabled: !!currentWorkspaceId && !!workflowId,
        refetchInterval: (query) =>
            query.state.data?.some(r => r.status === 'queued' || r.status === 'running') ? 3000 : false
    })

    return <SectionPage
        title={t("pages.workflows.runs")}
        parents={[{ label: t("pages.workflows.title"), to: workflowsPath }, { label: workflow?.name, to: `${workflowsPath}/${workflowId}` }]}
    >
        <div className="bg-white dark:bg-neutral-800 rounded shadow-sm w-full max-w-3xl">
            {runs.length === 0 ? (
                <div className="p-8 text-center text-sm text-muted-foreground">
                    {t("pages.workflows.noRuns")}
                </div>
            ) : (
                <div className="divide-y divide-neutral-100 dark:divide-neutral-700">
                    {runs.map(run => (
                        <Link
                            key={run.id}
                            to={run.id}
                            className="flex items-center gap-4 p-4 hover:bg-neutral-50 dark:hover:bg-neutral-700/50"
                        >
                            <span className="font-mono text-sm text-muted-foreground w-12 shrink-0">
                                #{run.run_number}
                            </span>
                            <div className="flex-1 min-w-0">
                                <StatusBadge status={run.status} />
                                <div className="text-xs text-muted-foreground mt-0.5">
                                    {run.event} · {new Date(run.created_at).toLocaleString()}
                                </div>
                            </div>
                        </Link>
                    ))}
                </div>
            )}
        </div>
    </SectionPage>
}

export default RunsPage
