import { useParams } from "react-router-dom"
import { useQuery } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { getView } from "@/api/view"
import useCurrentWorkspaceId from "@/hooks/use-currentworkspace-id"
import KanbanViewComponent from "@/components/views/kanban/KanbanViewComponent"
import ViewPage from "@/components/views/common/ViewPage"

const KanbanPage = () => {
    const { t } = useTranslation()
    const { kanbanId } = useParams<{ kanbanId: string }>()
    const currentWorkspaceId = useCurrentWorkspaceId()

    const { data: view, isLoading: isViewLoading } = useQuery({
        queryKey: ['view', currentWorkspaceId, kanbanId],
        queryFn: () => getView(currentWorkspaceId, kanbanId!),
        enabled: !!currentWorkspaceId && !!kanbanId,
    })

    if (isViewLoading) {
        return <div className="flex justify-center items-center h-full">{t('common.loading')}</div>
    }

    if (!view) {
        return <div className="flex justify-center items-center h-full">{t('views.viewNotFound')}</div>
    }

    return (
        <ViewPage view={view} workspaceId={currentWorkspaceId}>
            <KanbanViewComponent
                workspaceId={currentWorkspaceId}
                viewId={view.id}
            />
        </ViewPage>
    )
}

export default KanbanPage
