import { ComponentProps, lazy, Suspense } from "react"
import Loader from "@/components/loader/Loader"

/**
 * The whiteboard and spreadsheet are large and most notes embed neither, so
 * places that only may show one load it on demand.
 */
const Whiteboard = lazy(() => import("./whiteboard/WhiteboardViewComponent"))
const Spreadsheet = lazy(() => import("./spreadsheet/SpreadsheetViewComponent"))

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
