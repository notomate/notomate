import { Link, useLocation } from "react-router-dom"
import { LogIn, LogOut } from "lucide-react"
import { useTranslation } from "react-i18next"
import { useCurrentUserStore } from "@/stores/current-user"
import Avatar from "@/components/avatar/Avatar"
import { cn } from "@/lib/utils"
import useSignOut from "@/hooks/use-sign-out"

const buttonClass = "w-full flex items-center gap-2 px-2 py-2 rounded-md text-sm text-left transition-colors hover:bg-neutral-100 dark:hover:bg-neutral-700"

/**
 * Foot of the sidebar: Sign out and the signed-in user's avatar, which opens
 * the account settings; or Sign in. Collapsed, large screens show only the icons.
 */
const UserMenu = ({ collapsed, onNavigate }: { collapsed: boolean, onNavigate?: () => void }) => {
    const { t } = useTranslation()
    const { pathname } = useLocation()
    const { user } = useCurrentUserStore()
    const signOut = useSignOut()

    const collapsedClass = collapsed && "relative lg:justify-center lg:px-0"
    const labelClass = cn(collapsed && "lg:sr-only")

    if (!user) {
        return (
            <Link to="/signin" onClick={onNavigate} title={collapsed ? t("actions.signin") : undefined} className={cn(buttonClass, "text-gray-700 dark:text-gray-200", collapsedClass)}>
                <LogIn size={16} className="shrink-0" />
                <span className={labelClass}>{t("actions.signin")}</span>
            </Link>
        )
    }

    return (
        <div className={cn("flex items-center justify-between gap-1", collapsed && "lg:flex-col")}>
            <button
                onClick={() => signOut.mutate()}
                disabled={signOut.isPending}
                title={t("actions.signout")}
                className={cn("shrink-0 flex items-center gap-1.5 px-2 py-2 rounded-md text-sm text-muted-foreground transition-colors hover:bg-neutral-100 dark:hover:bg-neutral-700 hover:text-red-600 dark:hover:text-red-400 disabled:opacity-50", collapsedClass, collapsed && "lg:w-full")}
            >
                <LogOut size={16} />
                <span className={labelClass}>{t("actions.signout")}</span>
            </button>
            <Link
                to="/account"
                onClick={onNavigate}
                title={`${user.name} · ${t("menu.settings")}`}
                aria-label={t("menu.settings")}
                aria-current={pathname.startsWith("/account") ? "page" : undefined}
                className={`shrink-0 p-1.5 rounded-full transition-colors hover:bg-neutral-100 dark:hover:bg-neutral-700 ${pathname.startsWith("/account") ? "ring-2 ring-primary" : ""}`}
            >
                <Avatar name={user.name} avatarUrl={user.avatar_url} size={24} />
            </Link>
        </div>
    )
}

export default UserMenu
