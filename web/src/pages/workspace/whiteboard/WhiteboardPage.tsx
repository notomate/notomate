import { useParams } from "react-router-dom"
import { useQuery } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { getView } from "@/api/view"
import useCurrentWorkspaceId from "@/hooks/use-currentworkspace-id"
import WhiteboardViewComponent from "@/components/views/whiteboard/WhiteboardViewComponent"
import ViewPage from "@/components/views/common/ViewPage"

const WhiteboardPage = () => {
    const { t } = useTranslation()
    const { whiteboardId } = useParams<{ whiteboardId: string }>()
    const currentWorkspaceId = useCurrentWorkspaceId()

    const { data: view, isLoading: isViewLoading } = useQuery({
        queryKey: ['view', currentWorkspaceId, whiteboardId],
        queryFn: () => getView(currentWorkspaceId, whiteboardId!),
        enabled: !!currentWorkspaceId && !!whiteboardId,
    })

    if (isViewLoading) {
        return <div className="flex justify-center items-center h-full">{t('common.loading')}</div>
    }

    if (!view) {
        return <div className="flex justify-center items-center h-full">{t('views.viewNotFound')}</div>
    }

    return (
        <ViewPage view={view} workspaceId={currentWorkspaceId}>
            <WhiteboardViewComponent
                view={view}
                workspaceId={currentWorkspaceId}
                viewId={whiteboardId}
            />
        </ViewPage>
    )
}

export default WhiteboardPage
