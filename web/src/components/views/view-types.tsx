import { CalendarDays, Kanban, ListOrdered, Map, PenTool, Sheet, type LucideIcon } from "lucide-react"
import type { ViewType } from "@/types/view"

/** Every view type, in the order lists and filters show them. */
export const VIEW_TYPES: ViewType[] = ['map', 'calendar', 'kanban', 'whiteboard', 'spreadsheet', 'tierlist']

/** Icon, translation key of the label, and route segment of each view type. */
export const VIEW_TYPE_INFO: Record<ViewType, { icon: LucideIcon; labelKey: string; path: string }> = {
    map: { icon: Map, labelKey: 'editor.MapView', path: 'map' },
    calendar: { icon: CalendarDays, labelKey: 'editor.CalendarView', path: 'calendar' },
    kanban: { icon: Kanban, labelKey: 'editor.KanbanView', path: 'kanban' },
    whiteboard: { icon: PenTool, labelKey: 'editor.WhiteboardView', path: 'whiteboard' },
    spreadsheet: { icon: Sheet, labelKey: 'editor.SpreadsheetView', path: 'spreadsheet' },
    tierlist: { icon: ListOrdered, labelKey: 'editor.TierListView', path: 'tierlist' },
}

/** Route of a view's own page. */
export const viewPath = (workspaceId: string, type: ViewType, viewId: string) =>
    `/workspaces/${workspaceId}/${VIEW_TYPE_INFO[type]?.path ?? type}/${viewId}`

/** Router state of a view's page. Links within the view pass it on. */
export interface ViewPageState {
    /** The note the view was opened from, which its header leads back to. */
    fromNoteId?: string
}
