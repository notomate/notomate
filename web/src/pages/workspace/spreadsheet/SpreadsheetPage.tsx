import { useParams } from "react-router-dom"
import { useQuery } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { getView } from "@/api/view"
import useCurrentWorkspaceId from "@/hooks/use-currentworkspace-id"
import SpreadsheetViewComponent from "@/components/views/spreadsheet/SpreadsheetViewComponent"
import ViewPage from "@/components/views/common/ViewPage"

const SpreadsheetPage = () => {
    const { t } = useTranslation()
    const { spreadsheetId } = useParams<{ spreadsheetId: string }>()
    const currentWorkspaceId = useCurrentWorkspaceId()

    const { data: view, isLoading: isViewLoading } = useQuery({
        queryKey: ['view', currentWorkspaceId, spreadsheetId],
        queryFn: () => getView(currentWorkspaceId, spreadsheetId!),
        enabled: !!currentWorkspaceId && !!spreadsheetId,
    })

    if (isViewLoading) {
        return <div className="flex justify-center items-center h-full">{t('common.loading')}</div>
    }

    if (!view) {
        return <div className="flex justify-center items-center h-full">{t('views.viewNotFound')}</div>
    }

    return (
        <ViewPage view={view} workspaceId={currentWorkspaceId}>
            <SpreadsheetViewComponent
                view={view}
                workspaceId={currentWorkspaceId}
                viewId={spreadsheetId}
            />
        </ViewPage>
    )
}

export default SpreadsheetPage
