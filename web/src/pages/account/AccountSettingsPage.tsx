import { useTranslation } from "react-i18next"
import { Navigate, NavLink, useNavigate, useParams } from "react-router-dom"
import useDocumentTitle from "@/hooks/use-document-title"
import { useCurrentUserStore } from "@/stores/current-user"
import McpSettingsTab from "@/components/user/McpSettingsTab"
import { SelectField } from "@/components/ui/select-field"
import { cn } from "@/lib/utils"
import RunnersSection from "@/pages/workspace/settings/RunnersSection"
import { OWNER_TABS, SettingsTab, useSettingsSections } from "./settings-sections"
import AccountSection from "./AccountSection"
import PreferencesSection from "./PreferencesSection"
import ApiKeysSection from "./ApiKeysSection"
import UsersSection from "./UsersSection"

const AccountSettingsPage = () => {
    const { user } = useCurrentUserStore()
    const { t } = useTranslation()
    useDocumentTitle(t("menu.settings"))
    const navigate = useNavigate()
    const { section } = useParams<{ section: string }>()
    // Lists only what this user may open, so an unknown or owner-only section isn't found.
    const sections = useSettingsSections()
    const activeTab = sections.find((s) => s.value === section)?.value

    if (!user) return null
    if (!activeTab) return <Navigate to="/account/account" replace />

    return (
        <div className="h-full overflow-y-auto">
            <div className="w-full max-w-5xl p-4 lg:p-6 flex flex-col gap-4 lg:gap-6">
                {/* On phones the top bar already shows the title. */}
                <h1 className="hidden lg:block text-xl font-semibold">{t("menu.settings")}</h1>

                <div className="flex flex-col lg:flex-row lg:items-start gap-4 lg:gap-8">
                    {/* Sections are picked here only (the sidebar just links to this page):
                        a list where there is room for one, a dropdown elsewhere. */}
                    <SelectField
                        value={activeTab}
                        onChange={(value) => navigate(`/account/${value as SettingsTab}`)}
                        aria-label={t("menu.settings")}
                        className="lg:hidden h-11 rounded-xl"
                        options={sections}
                    />
                    <nav aria-label={t("menu.settings")} className="hidden lg:flex flex-col gap-0.5 w-48 shrink-0 sticky top-6">
                        {sections.map(({ value, label, icon: Icon }) => (
                            <NavLink
                                key={value}
                                to={`/account/${value}`}
                                className={({ isActive }) => cn(
                                    "flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50",
                                    value === OWNER_TABS[0] && "mt-4",
                                    isActive
                                        ? "bg-neutral-200/70 dark:bg-neutral-700 font-medium text-heading"
                                        : "text-muted-foreground hover:bg-neutral-200/40 dark:hover:bg-neutral-800",
                                )}
                            >
                                <Icon size={16} className="shrink-0" />
                                <span className="truncate">{label}</span>
                            </NavLink>
                        ))}
                    </nav>

                    <div className="flex-1 min-w-0 w-full flex flex-col gap-4">
                        {activeTab === 'account' && <AccountSection user={user} />}
                        {activeTab === 'preferences' && <PreferencesSection user={user} />}
                        {activeTab === 'apiKeys' && <ApiKeysSection userId={user.id} />}
                        {activeTab === 'mcp' && <McpSettingsTab />}
                        {activeTab === 'users' && <UsersSection currentUserId={user.id} />}
                        {activeTab === 'system' && <RunnersSection />}
                    </div>
                </div>
            </div>
        </div>
    )
}

export default AccountSettingsPage
