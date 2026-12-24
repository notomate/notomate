import { ComponentProps, lazy, Suspense } from "react"
import Loader from "@/components/loader/Loader"

/**
 * The whiteboard, spreadsheet, tier list and kanban are large and most notes embed none, so
 * places that only may show one load it on demand.
 */
const Whiteboard = lazy(() => import("./whiteboard/WhiteboardViewComponent"))
const Spreadsheet = lazy(() => import("./spreadsheet/SpreadsheetViewComponent"))
const TierList = lazy(() => import("./tierlist/TierListViewComponent"))
const Kanban = lazy(() => import("./kanban/KanbanViewComponent"))

export const LazyWhiteboardView = (props: ComponentProps<typeof Whiteboard>) => (
    <Suspense fallback={<Loader />}>
        <Whiteboard {...props} />
    </Suspense>
)

export const LazySpreadsheetView = (props: ComponentProps<typeof Spreadsheet>) => (
    <Suspense fallback={<Loader />}>
        <Spreadsheet {...props} />
    </Suspense>
)

export const LazyTierListView = (props: ComponentProps<typeof TierList>) => (
    <Suspense fallback={<Loader />}>
        <TierList {...props} />
    </Suspense>
)

export const LazyKanbanView = (props: ComponentProps<typeof Kanban>) => (
    <Suspense fallback={<Loader />}>
        <Kanban {...props} />
    </Suspense>
)
