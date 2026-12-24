import { useParams } from "react-router-dom"
import { useQuery } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { getView } from "@/api/view"
import useCurrentWorkspaceId from "@/hooks/use-currentworkspace-id"
import KanbanViewComponent from "@/components/views/kanban/KanbanViewComponent"
import ViewHeader from "@/components/views/common/ViewHeader"
import OneColumn from "@/components/onecolumn/OneColumn"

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
        <OneColumn>
            <div className="flex flex-col h-full min-h-0">
                <ViewHeader
                    viewId={view.id}
                    workspaceId={currentWorkspaceId}
                    viewName={view.name}
                    viewType="kanban"
                />
                <div className="flex-1 min-h-0 overflow-hidden">
                    <KanbanViewComponent
                        workspaceId={currentWorkspaceId}
                        viewId={view.id}
                    />
                </div>
            </div>
        </OneColumn>
    )
}

export default KanbanPage
