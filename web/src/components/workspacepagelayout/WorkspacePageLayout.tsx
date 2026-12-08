import { Suspense } from "react"
import { Outlet } from "react-router-dom"
import Loader from "@/components/loader/Loader"
import WorkspaceHeader from "@/components/workspaceheader/WorkspaceHeader"

/** Every workspace page: the mobile top bar above the page. */
const WorkspacePageLayout = () => (
    <>
        <WorkspaceHeader />
        <div className="flex-1 overflow-hidden">
            <Suspense fallback={<Loader />}>
                <Outlet />
            </Suspense>
        </div>
    </>
)

export default WorkspacePageLayout
