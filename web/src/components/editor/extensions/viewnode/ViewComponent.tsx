import { NodeViewProps, NodeViewWrapper } from "@/components/noteeditor/nodeView"
import { ExternalLink, Loader2 } from "lucide-react"
import { useEffect, useRef } from "react"
import { useNavigate } from "react-router-dom"
import { useQuery } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { ViewType } from "@/types/view"
import { getView } from "@/api/view"
import { LazySpreadsheetView, LazyTierListView, LazyKanbanView, LazyWhiteboardView } from "@/components/views/lazy-views"
import CalendarEmbed from "@/components/views/calendar/CalendarEmbed"
import { MapInlinePreview } from "./ViewNodeInlinePreview"
import { VIEW_TYPE_INFO, viewPath, type ViewPageState } from "@/components/views/view-types"
import ViewPicker from "./ViewPicker"

const INLINE_TYPES: ViewType[] = ['spreadsheet', 'whiteboard', 'map', 'calendar', 'kanban', 'tierlist']

const ViewComponent: React.FC<NodeViewProps> = ({ node, extension, updateAttributes, deleteNode }) => {
    // `pick`: inserted as "Existing view", so it waits for a view to be chosen instead of creating one.
    const { viewId, viewType, name, pick } = node.attrs
    const navigate = useNavigate()
    const { t } = useTranslation()
    const hasCreated = useRef(false)
    const { icon: TypeIcon, labelKey } = VIEW_TYPE_INFO[viewType as ViewType] ?? VIEW_TYPE_INFO.map
    const typeLabel = t(labelKey)

    // The block keeps the name it was embedded with; show the view's current one,
    // so a rename elsewhere shows here too. Same cache as the view's own page.
    const { data: liveView } = useQuery({
        queryKey: ['view', extension.options.workspaceId, viewId],
        queryFn: () => getView(extension.options.workspaceId, viewId),
        enabled: !!viewId && !!extension.options.workspaceId,
        retry: false,
    })
    const displayName: string = liveView?.name || name

    useEffect(() => {
        if (viewId || pick || hasCreated.current) return
        hasCreated.current = true

        const { workspaceId, noteId, createView } = extension.options

        createView(workspaceId, {
            note_id: noteId,
            name: typeLabel,
            type: viewType,
            visibility: 'workspace',
        }).then((newView: { id: string; name: string }) => {
            updateAttributes({ viewId: newView.id, name: newView.name })
        }).catch(() => {
            deleteNode()
        })
    }, [])

    // The view's page links back to this note.
    const openedFrom: ViewPageState = { fromNoteId: extension.options.noteId }

    const handleNavigate = () => {
        if (!viewId) return
        const { workspaceId } = extension.options
        navigate(viewPath(workspaceId, viewType, viewId), { state: openedFrom })
    }

    if (!viewId && pick) {
        return (
            <NodeViewWrapper className="view-node my-1">
                <ViewPicker
                    workspaceId={extension.options.workspaceId}
                    onSelect={(v) => updateAttributes({ viewId: v.id, viewType: v.type, name: v.name, pick: false })}
                    onCancel={deleteNode}
                />
            </NodeViewWrapper>
        )
    }

    if (!viewId) {
        return (
            <NodeViewWrapper className="view-node my-1">
                <div className="flex items-center gap-2 border dark:border-neutral-700 rounded-lg p-3 bg-gray-50 dark:bg-neutral-800/50">
                    <Loader2 size={16} className="text-muted-foreground animate-spin flex-shrink-0" />
                    <span className="text-sm text-muted-foreground">{t('views.creating', 'Creating view...')}</span>
                </div>
            </NodeViewWrapper>
        )
    }

    const { workspaceId } = extension.options

    if (INLINE_TYPES.includes(viewType as ViewType)) {
        return (
            <NodeViewWrapper className="view-node my-1">
                <div
                    className="border dark:border-neutral-700 rounded-lg overflow-hidden group"
                >
                    <div className="flex items-center gap-2 px-3 py-2 bg-gray-50 dark:bg-neutral-800/50 border-b dark:border-neutral-700">
                        <span className="text-blue-500 dark:text-blue-400 flex-shrink-0"><TypeIcon size={16} /></span>
                        <span className="flex-1 text-sm font-medium text-gray-700 dark:text-gray-300 truncate">{displayName || typeLabel}</span>
                        {/* Shown on hover, or always where there is no hover (touch screens). */}
                        <div className="flex items-center gap-1 [@media(hover:hover)]:opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                            <button
                                onClick={(e) => { e.stopPropagation(); handleNavigate() }}
                                className="p-1 [@media(hover:none)]:p-2 [@media(hover:none)]:-my-1 hover:bg-gray-100 dark:hover:bg-neutral-800 rounded transition-colors"
                                title={t("actions.openNote")}
                                aria-label={t("actions.openNote")}
                            >
                                <ExternalLink className="w-3 h-3 [@media(hover:none)]:w-4 [@media(hover:none)]:h-4 text-muted-foreground" />
                            </button>
                        </div>
                    </div>
                    {/* Tier lists, kanbans and calendars are read as a whole, so they grow with their content instead of scrolling. */}
                    <div className={['tierlist', 'kanban', 'calendar'].includes(viewType) ? 'w-full' : 'h-80 w-full'}>
                        {viewType === 'spreadsheet' && (
                            <LazySpreadsheetView viewId={viewId} workspaceId={workspaceId} readOnly={true} />
                        )}
                        {viewType === 'whiteboard' && (
                            <LazyWhiteboardView viewId={viewId} workspaceId={workspaceId} readOnly={true} />
                        )}
                        {viewType === 'map' && (
                            <MapInlinePreview viewId={viewId} workspaceId={workspaceId} />
                        )}
                        {viewType === 'calendar' && (
                            <CalendarEmbed
                                viewId={viewId}
                                workspaceId={workspaceId}
                                onSlotClick={(slotId) => navigate(`${viewPath(workspaceId, 'calendar', viewId)}/slot/${slotId}`, { state: openedFrom })}
                            />
                        )}
                        {viewType === 'kanban' && (
                            <LazyKanbanView viewId={viewId} workspaceId={workspaceId} readOnly={true} />
                        )}
                        {viewType === 'tierlist' && (
                            <LazyTierListView viewId={viewId} workspaceId={workspaceId} readOnly={true} />
                        )}
                    </div>
                </div>
            </NodeViewWrapper>
        )
    }

    return (
        <NodeViewWrapper className="view-node my-1">
            <div
                className="flex items-center gap-2 border dark:border-neutral-700 rounded-lg p-3 bg-gray-50 dark:bg-neutral-800/50 group cursor-pointer hover:bg-gray-100 dark:hover:bg-neutral-700/50 transition-colors"
                onClick={handleNavigate}
            >
                <span className="text-blue-500 dark:text-blue-400 flex-shrink-0"><TypeIcon size={16} /></span>
                <span className={`flex-1 text-sm font-medium truncate ${displayName ? 'text-gray-700 dark:text-gray-300' : 'text-muted-foreground italic'}`}>
                    {displayName || typeLabel}
                </span>
                <span className="text-xs text-muted-foreground flex-shrink-0 px-1.5 py-0.5 rounded bg-gray-100 dark:bg-neutral-700">
                    {typeLabel}
                </span>
                <ExternalLink size={14} className="text-muted-foreground flex-shrink-0 opacity-0 group-hover:opacity-100 transition-opacity" />
            </div>
        </NodeViewWrapper>
    )
}

export default ViewComponent
