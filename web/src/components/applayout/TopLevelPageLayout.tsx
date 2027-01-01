import { Suspense } from "react"
import { Outlet, useLocation } from "react-router-dom"
import { useTranslation } from "react-i18next"
import Loader from "@/components/loader/Loader"
import MobileTopBar from "@/components/mobiletopbar/MobileTopBar"
import { useCurrentUserStore } from "@/stores/current-user"
import { useAppLayout } from "@/components/applayout/AppLayout"

/** Mobile top bar showing the page name, for pages outside a workspace (Home, a user's notes, Explore, account settings). */
const TopLevelPageLayout = () => {
    const { onOpenSidebar } = useAppLayout()
    const { pathname } = useLocation()
    const { t } = useTranslation()
    const userId = useCurrentUserStore((s) => s.user?.id)

    const title = pathname.startsWith("/home")
        ? t("menu.home")
        : pathname.startsWith("/users/")
        ? t(userId && pathname === `/users/${userId}` ? "menu.myNotes" : "menu.notes")
        : pathname.startsWith("/explore")
        ? t("menu.explore")
        : pathname.startsWith("/account")
            ? t("menu.settings")
            : "Notomate"

    return (
        <>
            <MobileTopBar title={title} onOpenSidebar={onOpenSidebar} />
            <div className="flex-1 overflow-hidden">
                <Suspense fallback={<Loader />}>
                    <Outlet />
                </Suspense>
            </div>
        </>
    )
}

export default TopLevelPageLayout
