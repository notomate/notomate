import { useState, useEffect } from 'react'
import { MapContainer, TileLayer, Marker } from 'react-leaflet'
import { Icon } from 'leaflet'
import { LoaderCircle } from 'lucide-react'
import { getView, getViewObjects } from '@/api/view'
import { View, ViewObject, MapMarkerData } from '@/types/view'

const markerIcon = new Icon({
    iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
    iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
    shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
    iconSize: [25, 41],
    iconAnchor: [12, 41],
    shadowSize: [41, 41],
})

interface PreviewProps {
    viewId: string
    workspaceId: string
}

function useViewPreviewData(workspaceId: string, viewId: string) {
    const [view, setView] = useState<View | null>(null)
    const [viewObjects, setViewObjects] = useState<ViewObject[]>([])
    const [loading, setLoading] = useState(true)

    useEffect(() => {
        if (!workspaceId || !viewId) return
        Promise.all([getView(workspaceId, viewId), getViewObjects(workspaceId, viewId)])
            .then(([v, objs]) => { setView(v); setViewObjects(objs) })
            .catch(() => {})
            .finally(() => setLoading(false))
    }, [workspaceId, viewId])

    return { view, viewObjects, loading }
}

const LoadingState = () => (
    <div className="flex items-center justify-center h-full bg-white dark:bg-neutral-900">
        <LoaderCircle size={20} className="text-muted-foreground animate-spin" />
    </div>
)

export const MapInlinePreview: React.FC<PreviewProps> = ({ viewId, workspaceId }) => {
    const { view, viewObjects, loading } = useViewPreviewData(workspaceId, viewId)

    if (loading) return <LoadingState />

    const markers = viewObjects
        .filter(obj => obj.type === 'map_marker')
        .map(obj => { try { return JSON.parse(obj.data) as MapMarkerData } catch { return null } })
        .filter((m): m is MapMarkerData => m !== null && m.lat != null && m.lng != null)

    let center: [number, number] = [25.033, 121.565]
    let zoom = 12
    if (view?.data) {
        try {
            const vd = JSON.parse(view.data)
            if (vd.center?.lat != null) { center = [vd.center.lat, vd.center.lng]; zoom = vd.zoom ?? zoom }
        } catch {}
    }
    if (markers.length > 0 && center[0] === 25.033) center = [markers[0].lat, markers[0].lng]

    return (
        <div className="h-full w-full">
            <MapContainer
                center={center}
                zoom={zoom}
                className="h-full w-full"
                zoomControl={false}
                scrollWheelZoom={false}
                dragging={false}
                doubleClickZoom={false}
                attributionControl={false}
            >
                <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
                {markers.map((m, i) => (
                    <Marker key={i} position={[m.lat, m.lng]} icon={markerIcon} />
                ))}
            </MapContainer>
        </div>
    )
}
