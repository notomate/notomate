import useDocumentTitle from "@/hooks/use-document-title"
import { useState } from "react"
import { useParams, Outlet } from "react-router-dom"
import { useMutation, useQuery } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { MapPin } from "lucide-react"
import { getView, getViewObjects, createViewObject, deleteViewObject } from "@/api/view"
import { useToastStore } from "@/stores/toast"
import { TwoColumn, TwoColumnMain, TwoColumnSidebar, useTwoColumn } from "@/components/twocolumn"
import ViewPage from "@/components/views/common/ViewPage"
import HeaderAction from "@/components/sectionpage/HeaderAction"
import MapViewComponent from "@/components/views/map/MapViewComponent"
import MapMarkersList from "@/components/views/map/MapMarkersList"
import useCurrentWorkspaceId from "@/hooks/use-currentworkspace-id"

/** Opens the marker list where it is a sheet instead of a column. */
const MarkersAction = () => {
    const { t } = useTranslation()
    const { toggleSidebar } = useTwoColumn()
    return <HeaderAction icon={MapPin} label={t("views.mapMarkers")} onClick={toggleSidebar} className="lg:hidden" />
}

const MapPage = () => {
    const { t } = useTranslation()
    const { mapId, markerId } = useParams<{ mapId: string; markerId?: string }>()
    const currentWorkspaceId = useCurrentWorkspaceId()
    const { addToast } = useToastStore()
    const [isCreating, setIsCreating] = useState(false)
    const [newObjectName, setNewObjectName] = useState("")
    const [newObjectData, setNewObjectData] = useState("")

    const { data: view, isLoading: isViewLoading } = useQuery({
        queryKey: ['view', currentWorkspaceId, mapId],
        queryFn: () => getView(currentWorkspaceId, mapId!),
        enabled: !!currentWorkspaceId && !!mapId,
    })
    useDocumentTitle(view?.name)

    const { data: viewObjects, refetch: refetchViewObjects } = useQuery({
        queryKey: ['view-objects', currentWorkspaceId, mapId],
        queryFn: () => getViewObjects(currentWorkspaceId, mapId!),
        enabled: !!currentWorkspaceId && !!mapId,
    })

    const createMutation = useMutation({
        mutationFn: (data: { name: string; data: string }) =>
            createViewObject(currentWorkspaceId, mapId!, {
                name: data.name,
                type: 'map_marker',
                data: data.data
            }),
        onSuccess: () => {
            refetchViewObjects()
            handleCloseModal()
        },
        onError: () => {
            addToast({ title: t('views.objectCreatedError'), type: 'error' })
        }
    })

    const deleteMutation = useMutation({
        mutationFn: (objectId: string) => deleteViewObject(currentWorkspaceId, mapId!, objectId),
        onSuccess: () => {
            refetchViewObjects()
        },
        onError: () => {
            addToast({ title: t('views.objectDeletedError'), type: 'error' })
        }
    })

    const handleCloseModal = () => {
        setIsCreating(false)
        setNewObjectName("")
        setNewObjectData("")
    }

    const handleCreate = () => {
        if (newObjectName.trim()) {
            createMutation.mutate({ name: newObjectName.trim(), data: newObjectData })
        }
    }

    const handleDelete = (objectId: string) => {
        if (window.confirm(t('views.deleteObjectConfirm'))) {
            deleteMutation.mutate(objectId)
        }
    }

    if (isViewLoading) {
        return <div className="flex justify-center items-center h-screen">{t('common.loading')}</div>
    }

    if (!view) {
        return <div className="flex justify-center items-center h-screen">{t('views.viewNotFound')}</div>
    }

    return (
        <TwoColumn defaultBottomSheetOpen={!!markerId}>
            <ViewPage view={view} workspaceId={currentWorkspaceId} actions={<MarkersAction />} className="flex p-0 overflow-hidden">
                <TwoColumnMain>
                    <MapViewComponent viewObjects={viewObjects || []} view={view} focusedObjectId={markerId} />
                </TwoColumnMain>

                <TwoColumnSidebar>
                    {markerId ? (
                        <Outlet context={{
                            view,
                            viewObjects: viewObjects || [],
                            workspaceId: currentWorkspaceId,
                            viewId: mapId
                        }} />
                    ) : (
                        <MapMarkersList
                            markers={viewObjects || []}
                            workspaceId={currentWorkspaceId}
                            mapId={mapId!}
                            focusedMarkerId={markerId}
                            onDelete={handleDelete}
                            isDeleting={deleteMutation.isPending}
                            isCreating={isCreating}
                            setIsCreating={setIsCreating}
                            handleCloseModal={handleCloseModal}
                            newObjectName={newObjectName}
                            setNewObjectName={setNewObjectName}
                            newObjectData={newObjectData}
                            setNewObjectData={setNewObjectData}
                            handleCreate={handleCreate}
                            createMutation={createMutation}
                        />
                    )}
                </TwoColumnSidebar>
            </ViewPage>
        </TwoColumn>
    )
}

export default MapPage
