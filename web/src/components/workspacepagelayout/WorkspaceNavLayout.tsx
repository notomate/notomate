import { Suspense } from "react"
import { Outlet } from "react-router-dom"
import Loader from "@/components/loader/Loader"
import WorkspaceNav from "@/components/workspaceheader/WorkspaceNav"
import useCurrentWorkspaceId from "@/hooks/use-currentworkspace-id"

/**
 * The workspace's section pages: from `lg` its links stay in a column beside the
 * page, where the workspace home has them. Below it the page has the full width.
 */
const WorkspaceNavLayout = () => {
    const workspaceId = useCurrentWorkspaceId()
    return (
        <div className="h-full flex lg:bg-neutral-50 lg:dark:bg-neutral-950">
            <div className="hidden lg:block w-52 shrink-0 overflow-y-auto">
                <WorkspaceNav workspaceId={workspaceId} />
            </div>
            <div className="flex-1 min-w-0 h-full">
                <Suspense fallback={<Loader />}>
                    <Outlet />
                </Suspense>
            </div>
        </div>
    )
}

export default WorkspaceNavLayout
