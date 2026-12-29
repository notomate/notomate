import { useParams } from "react-router-dom"
import { useQuery } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { getView } from "@/api/view"
import useCurrentWorkspaceId from "@/hooks/use-currentworkspace-id"
import TierListViewComponent from "@/components/views/tierlist/TierListViewComponent"
import ViewPage from "@/components/views/common/ViewPage"

const TierListPage = () => {
    const { t } = useTranslation()
    const { tierListId } = useParams<{ tierListId: string }>()
    const currentWorkspaceId = useCurrentWorkspaceId()

    const { data: view, isLoading: isViewLoading } = useQuery({
        queryKey: ['view', currentWorkspaceId, tierListId],
        queryFn: () => getView(currentWorkspaceId, tierListId!),
        enabled: !!currentWorkspaceId && !!tierListId,
    })

    if (isViewLoading) {
        return <div className="flex justify-center items-center h-full">{t('common.loading')}</div>
    }

    if (!view) {
        return <div className="flex justify-center items-center h-full">{t('views.viewNotFound')}</div>
    }

    return (
        <ViewPage view={view} workspaceId={currentWorkspaceId}>
            <TierListViewComponent
                workspaceId={currentWorkspaceId}
                viewId={view.id}
            />
        </ViewPage>
    )
}

export default TierListPage
