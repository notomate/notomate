import { useTranslation } from "react-i18next"
import { Navigate, useNavigate, useParams } from "react-router-dom"
import useDocumentTitle from "@/hooks/use-document-title"
import { useTheme, Theme } from "@/providers/Theme"
import { useCurrentUserStore } from "@/stores/current-user"
import { toast } from "@/stores/toast"
import { useState, useEffect, useRef } from "react"
import { updatePreferences, uploadAvatar, removeAvatar, updateEmail, changePassword } from "@/api/user"
import { listAPIKeys, createAPIKey, deleteAPIKey, APIKey, APIKeyScope, CreateAPIKeyRequest } from "@/api/apikey"
import { listOAuthGrants, deleteOAuthGrant, OAuthGrant } from "@/api/oauth"
import McpSettingsTab from "@/components/user/McpSettingsTab"
import { OWNER_TABS, SETTINGS_TABS, SettingsTab, useSettingsSections } from "./settings-sections"
import { SelectField } from "@/components/ui/select-field"
import { listUsers, createUser, deleteUser, updateUserPassword, disableUser, enableUser, AdminUser, CreateUserRequest, UpdateUserPasswordRequest } from "@/api/admin"
import RunnersSection from "@/pages/workspace/settings/RunnersSection"
import Select from "@/components/select/Select"
import { LANGUAGE_NATIVE_NAMES } from "@/lib/languages"
import Avatar from "@/components/avatar/Avatar"
import { Modal } from "@/components/ui/modal"
import { Button } from "@/components/ui/button"
import { Trash2, Plus, Copy, AlertTriangle, UserX, UserCheck, Check, Camera, X, KeyRound, Users } from "lucide-react"
import { Skeleton } from "@/components/ui/skeleton"

// A full-access key has an empty scope, which a select option cannot hold.
const FULL_ACCESS_OPTION = "full"


const AccountSettingsPage = () => {
    const { user, fetchUser } = useCurrentUserStore()
    const { t, i18n } = useTranslation()
    useDocumentTitle(t("menu.settings"))
    const navigate = useNavigate()
    const { theme, setTheme, primaryColor, setPrimaryColor } = useTheme()!
    const avatarInputRef = useRef<HTMLInputElement>(null)
    const [avatarUploading, setAvatarUploading] = useState(false)
    const [avatarRemoving, setAvatarRemoving] = useState(false)
    const [editingEmail, setEditingEmail] = useState(false)
    const [emailValue, setEmailValue] = useState("")
    const [emailSaving, setEmailSaving] = useState(false)
    const [showOwnPasswordDialog, setShowOwnPasswordDialog] = useState(false)
    const [ownPasswordFormData, setOwnPasswordFormData] = useState({ newPassword: "", confirmPassword: "" })
    const [ownPasswordSaving, setOwnPasswordSaving] = useState(false)

    // Tab state
    const { section } = useParams<{ section: string }>()
    const isOwner = user?.role === 'owner'
    const isValidTab = SETTINGS_TABS.includes(section as SettingsTab)
        && (isOwner || !OWNER_TABS.includes(section as SettingsTab))
    const activeTab: SettingsTab = isValidTab ? section as SettingsTab : 'account'
    const setActiveTab = (tab: SettingsTab) => navigate(`/account/${tab}`)
    // Save only when the user changes a preference here; the theme provider
    // also updates these values when it loads the saved ones.
    const [prefsDirty, setPrefsDirty] = useState(0)
    const markPrefsChanged = () => setPrefsDirty(n => n + 1)

    // Preferences state
    const themes: Theme[] = ["light", "dark"]
    const supportedLanguages = i18n.options.supportedLngs && i18n.options.supportedLngs?.filter(l => l !== "cimode") || []

    const languageNativeNames = LANGUAGE_NATIVE_NAMES

    const PRESET_COLORS = [
        { name: 'Orange', value: '#f97316' },
        { name: 'Blue', value: '#3b82f6' },
        { name: 'Green', value: '#22c55e' },
        { name: 'Purple', value: '#a855f7' },
        { name: 'Pink', value: '#ec4899' },
        { name: 'Red', value: '#ef4444' },
        { name: 'Indigo', value: '#6366f1' },
        { name: 'Teal', value: '#14b8a6' },
    ]

    // API Keys state
    const [apiKeys, setApiKeys] = useState<APIKey[]>([])
    const [loading, setLoading] = useState(false)
    const [showCreationDialog, setShowCreationDialog] = useState(false)
    const [newKeyName, setNewKeyName] = useState("")
    const [newKeyExpiresAt, setNewKeyExpiresAt] = useState("")
    const [newKeyScope, setNewKeyScope] = useState<APIKeyScope>("mcp:read")
    const [oauthGrants, setOAuthGrants] = useState<OAuthGrant[]>([])
    const [createdKey, setCreatedKey] = useState<string | null>(null)

    // User Management state
    const [users, setUsers] = useState<AdminUser[]>([])
    const [usersLoading, setUsersLoading] = useState(false)
    const [showUserDialog, setShowUserDialog] = useState(false)
    const [userFormData, setUserFormData] = useState({
        name: "",
        email: "",
        password: "",
        confirmPassword: "",
        role: "user"
    })
    const [showPasswordDialog, setShowPasswordDialog] = useState(false)
    const [passwordFormData, setPasswordFormData] = useState({
        userId: "",
        newPassword: "",
        confirmPassword: ""
    })

    // Preferences handlers
    const handleSelectedLangChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
        i18n.changeLanguage(e.target.value)
        markPrefsChanged()
    }

    const handleThemeChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
        const newTheme = e.target.value as Theme
        setTheme(newTheme)
        markPrefsChanged()
    }

    const savePreferences = async () => {
        if (!user) return

        const updatedUser = {
            ...user,
            preferences: {
                lang: i18n.language,
                theme: theme,
                primaryColor: primaryColor
            }
        }

        try {
            await updatePreferences(updatedUser)
        } catch (err) {
            toast.error(t("messages.settingsUpdateFailed"))
        }
    }

    // API Keys handlers
    const loadAPIKeys = async () => {
        if (!user) return

        setLoading(true)
        try {
            const [keys, grants] = await Promise.all([listAPIKeys(user.id), listOAuthGrants(user.id)])
            setApiKeys(keys)
            setOAuthGrants(grants)
        } catch (err) {
            toast.error(t("messages.apiKeyLoadFailed"))
        } finally {
            setLoading(false)
        }
    }

    const handleCreateAPIKey = async () => {
        if (!user || !newKeyName.trim()) {
            toast.error(t("messages.apiKeyNameRequired"))
            return
        }

        try {
            const request: CreateAPIKeyRequest = {
                name: newKeyName.trim(),
                scope: newKeyScope,
            }

            if (newKeyExpiresAt) {
                request.expires_at = new Date(newKeyExpiresAt).toISOString()
            }

            const response = await createAPIKey(user.id, request)
            setCreatedKey(response.full_key)
            setNewKeyName("")
            setNewKeyExpiresAt("")
            setNewKeyScope("mcp:read")
            await loadAPIKeys()
            toast.success(t("messages.apiKeyCreated"))
        } catch (err) {
            toast.error(t("messages.apiKeyCreateFailed"))
        }
    }

    const settingsSections = useSettingsSections()

    const scopeLabel = (scope: string) =>
        scope === "mcp:read" ? t("pages.preferences.scopeMcpRead")
            : scope === "mcp:write" ? t("pages.preferences.scopeMcpWrite")
                : t("pages.preferences.scopeFull")

    const handleDeleteOAuthGrant = async (grantId: string) => {
        if (!user) return
        try {
            await deleteOAuthGrant(user.id, grantId)
            await loadAPIKeys()
            toast.success(t("messages.oauthGrantDeleted"))
        } catch (err) {
            toast.error(t("messages.oauthGrantDeleteFailed"))
        }
    }

    const handleDeleteAPIKey = async (keyId: string) => {
        if (!user) return

        if (!confirm(t("pages.preferences.deleteKeyConfirm"))) {
            return
        }

        try {
            await deleteAPIKey(user.id, keyId)
            await loadAPIKeys()
            toast.success(t("messages.apiKeyDeleted"))
        } catch (err) {
            toast.error(t("messages.apiKeyDeleteFailed"))
        }
    }

    const copyToClipboard = (text: string) => {
        navigator.clipboard.writeText(text)
        toast.success(t("messages.copied"))
    }

    const formatDate = (dateString: string) => {
        if (!dateString) return t("pages.preferences.never")
        return new Date(dateString).toLocaleDateString()
    }

    const isExpired = (expiresAt: string) => {
        if (!expiresAt) return false
        return new Date(expiresAt) < new Date()
    }

    // User Management handlers
    const loadUsers = async () => {
        if (!isOwner) return

        setUsersLoading(true)
        try {
            const usersList = await listUsers()
            setUsers(usersList)
        } catch (err) {
            toast.error(t("messages.userLoadFailed"))
        } finally {
            setUsersLoading(false)
        }
    }

    const handleCreateUser = async () => {
        if (!userFormData.name.trim()) {
            toast.error(t("messages.userNameRequired"))
            return
        }
        if (!userFormData.email.trim()) {
            toast.error(t("messages.userEmailRequired"))
            return
        }
        if (!userFormData.password) {
            toast.error(t("messages.userPasswordRequired"))
            return
        }
        if (userFormData.password !== userFormData.confirmPassword) {
            toast.error(t("messages.passwordMismatch"))
            return
        }

        try {
            const request: CreateUserRequest = {
                name: userFormData.name.trim(),
                email: userFormData.email.trim(),
                password: userFormData.password,
                role: userFormData.role
            }
            await createUser(request)
            setUserFormData({ name: "", email: "", password: "", confirmPassword: "", role: "user" })
            setShowUserDialog(false)
            await loadUsers()
            toast.success(t("messages.userCreated"))
        } catch (err) {
            toast.error(t("messages.userCreateFailed"))
        }
    }

    const handleDeleteUser = async (userId: string) => {
        if (!confirm(t("pages.preferences.deleteUserConfirm"))) {
            return
        }

        try {
            await deleteUser(userId)
            await loadUsers()
            toast.success(t("messages.userDeleted"))
        } catch (err) {
            toast.error(t("messages.userDeleteFailed"))
        }
    }

    const handleDisableUser = async (userId: string) => {
        if (!confirm(t("pages.preferences.disableUserConfirm"))) {
            return
        }

        try {
            await disableUser(userId)
            await loadUsers()
            toast.success(t("messages.userDisabled"))
        } catch (err) {
            toast.error(t("messages.userUpdateFailed"))
        }
    }

    const handleEnableUser = async (userId: string) => {
        if (!confirm(t("pages.preferences.enableUserConfirm"))) {
            return
        }

        try {
            await enableUser(userId)
            await loadUsers()
            toast.success(t("messages.userEnabled"))
        } catch (err) {
            toast.error(t("messages.userUpdateFailed"))
        }
    }

    const handleChangePassword = async () => {
        if (!passwordFormData.newPassword) {
            toast.error(t("messages.userPasswordRequired"))
            return
        }
        if (passwordFormData.newPassword !== passwordFormData.confirmPassword) {
            toast.error(t("messages.passwordMismatch"))
            return
        }

        try {
            const request: UpdateUserPasswordRequest = {
                password: passwordFormData.newPassword
            }
            await updateUserPassword(passwordFormData.userId, request)
            setPasswordFormData({ userId: "", newPassword: "", confirmPassword: "" })
            setShowPasswordDialog(false)
            toast.success(t("messages.userUpdated"))
        } catch (err) {
            toast.error(t("messages.userUpdateFailed"))
        }
    }

    const openPasswordDialog = (userId: string) => {
        setPasswordFormData({ userId, newPassword: "", confirmPassword: "" })
        setShowPasswordDialog(true)
    }

    const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0]
        e.target.value = ""
        if (!file || !user) return

        if (!file.type.startsWith("image/")) {
            toast.error(t("messages.avatarInvalidType"))
            return
        }
        if (file.size > 5 * 1024 * 1024) {
            toast.error(t("messages.avatarTooLarge"))
            return
        }

        setAvatarUploading(true)
        try {
            await uploadAvatar(user.id, file)
            await fetchUser()
            toast.success(t("messages.avatarUploaded"))
        } catch (err) {
            toast.error(t("messages.avatarUploadFailed"))
        } finally {
            setAvatarUploading(false)
        }
    }

    const handleRemoveAvatar = async () => {
        if (!user) return

        setAvatarRemoving(true)
        try {
            await removeAvatar(user.id)
            await fetchUser()
            toast.success(t("messages.avatarRemoved"))
        } catch (err) {
            toast.error(t("messages.avatarRemoveFailed"))
        } finally {
            setAvatarRemoving(false)
        }
    }

    const startEditingEmail = () => {
        setEmailValue(user?.email || "")
        setEditingEmail(true)
    }

    const cancelEditingEmail = () => {
        setEditingEmail(false)
        setEmailValue("")
    }

    const handleSaveEmail = async () => {
        if (!user) return

        const trimmed = emailValue.trim()
        if (!trimmed) {
            toast.error(t("messages.userEmailRequired"))
            return
        }
        if (trimmed === user.email) {
            cancelEditingEmail()
            return
        }

        setEmailSaving(true)
        try {
            await updateEmail(user.id, trimmed)
            await fetchUser()
            setEditingEmail(false)
            toast.success(t("messages.emailUpdated"))
        } catch (err) {
            toast.error(t("messages.emailUpdateFailed"))
        } finally {
            setEmailSaving(false)
        }
    }

    const handleChangeOwnPassword = async () => {
        if (!user) return

        if (!ownPasswordFormData.newPassword) {
            toast.error(t("messages.userPasswordRequired"))
            return
        }
        if (ownPasswordFormData.newPassword !== ownPasswordFormData.confirmPassword) {
            toast.error(t("messages.passwordMismatch"))
            return
        }

        setOwnPasswordSaving(true)
        try {
            await changePassword(user.id, ownPasswordFormData.newPassword)
            setOwnPasswordFormData({ newPassword: "", confirmPassword: "" })
            setShowOwnPasswordDialog(false)
            toast.success(t("messages.passwordUpdated"))
        } catch (err) {
            toast.error(t("messages.passwordUpdateFailed"))
        } finally {
            setOwnPasswordSaving(false)
        }
    }

    useEffect(() => {
        if (!user || prefsDirty === 0) return
        savePreferences()
    }, [prefsDirty])

    useEffect(() => {
        if (activeTab === 'apiKeys') {
            loadAPIKeys()
        }
        if (activeTab === 'users' && isOwner) {
            loadUsers()
        }
    }, [activeTab, isOwner])

    if (user && section && !isValidTab) {
        return <Navigate to="/account/account" replace />
    }

    return (
        <>
            <div className="h-full flex flex-col">
                <div className="w-full max-w-[1000px] flex flex-col flex-1 min-h-0 p-4 md:p-6">
                        <div className="flex flex-col gap-4 flex-1 min-h-0">
                        {/* The only place to pick a settings section; the sidebar just links here. */}
                        <SelectField
                            value={activeTab}
                            onChange={(value) => setActiveTab(value as SettingsTab)}
                            aria-label={t("menu.settings")}
                            className="shrink-0 md:max-w-xs bg-neutral-100 dark:bg-neutral-700"
                            options={settingsSections}
                        />

                        <div className="space-y-4 overflow-y-auto flex-1 min-w-0">
                            {/* Account Tab */}
                            {activeTab === 'account' && (
                                <div className="w-full px-4">
                                    <div className="flex flex-col gap-6">
                                        {/* Avatar field */}
                                        <div className="flex flex-col">
                                            <div className="text-xs font-semibold text-muted-foreground mb-2">
                                                {t("pages.preferences.changeAvatar")}
                                            </div>
                                            <div className="relative w-fit">
                                                <Avatar name={user?.name} avatarUrl={user?.avatar_url} size={56} />
                                                <button
                                                    onClick={() => avatarInputRef.current?.click()}
                                                    disabled={avatarUploading || avatarRemoving}
                                                    className="absolute -bottom-1 -right-1 p-1 rounded-full bg-white dark:bg-neutral-800 border border-gray-200 dark:border-neutral-700 text-muted-foreground dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-neutral-800 transition-colors disabled:opacity-50"
                                                    title={t("pages.preferences.changeAvatar")}
                                                >
                                                    <Camera size={12} />
                                                </button>
                                                {user?.avatar_url && (
                                                    <button
                                                        onClick={handleRemoveAvatar}
                                                        disabled={avatarUploading || avatarRemoving}
                                                        className="absolute -top-1 -right-1 p-1 rounded-full bg-white dark:bg-neutral-800 border border-gray-200 dark:border-neutral-700 text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors disabled:opacity-50"
                                                        title={t("pages.preferences.removeAvatar")}
                                                    >
                                                        <X size={12} />
                                                    </button>
                                                )}
                                                <input
                                                    ref={avatarInputRef}
                                                    type="file"
                                                    accept="image/png,image/jpeg,image/gif,image/webp"
                                                    className="hidden"
                                                    onChange={handleAvatarChange}
                                                />
                                            </div>
                                        </div>

                                        {/* Name field */}
                                        <div className="flex flex-col">
                                            <div className="text-xs font-semibold text-muted-foreground mb-2">
                                                {t("form.username")}
                                            </div>
                                            <p className="text-sm font-medium">{user?.name}</p>
                                        </div>

                                        {/* Email field */}
                                        <div className="flex flex-col">
                                            <div className="text-xs font-semibold text-muted-foreground mb-2">
                                                {t("form.email")}
                                            </div>
                                            {editingEmail ? (
                                                <div className="flex items-center gap-2">
                                                    <input
                                                        type="email"
                                                        value={emailValue}
                                                        onChange={(e) => setEmailValue(e.target.value)}
                                                        autoFocus
                                                        className="min-w-0 flex-1 max-w-xs px-2 py-1.5 text-sm border rounded-md dark:bg-neutral-900 dark:border-neutral-700"
                                                    />
                                                    <button
                                                        onClick={handleSaveEmail}
                                                        disabled={emailSaving}
                                                        className="p-1.5 text-green-600 hover:bg-green-50 dark:hover:bg-green-900/20 rounded transition-colors disabled:opacity-50"
                                                        title={t("actions.save")}
                                                    >
                                                        <Check size={14} />
                                                    </button>
                                                    <button
                                                        onClick={cancelEditingEmail}
                                                        disabled={emailSaving}
                                                        className="p-1.5 text-muted-foreground hover:bg-gray-100 dark:hover:bg-neutral-800 rounded transition-colors disabled:opacity-50"
                                                        title={t("actions.cancel")}
                                                    >
                                                        <X size={14} />
                                                    </button>
                                                </div>
                                            ) : (
                                                <div className="flex items-center justify-between gap-2">
                                                    <p className="text-sm">{user?.email}</p>
                                                    <button
                                                        onClick={startEditingEmail}
                                                        className="text-xs font-medium text-primary hover:underline shrink-0"
                                                    >
                                                        {t("pages.preferences.changeEmail")}
                                                    </button>
                                                </div>
                                            )}
                                        </div>

                                        {/* Password field */}
                                        <div className="flex flex-col">
                                            <div className="text-xs font-semibold text-muted-foreground mb-2">
                                                {t("form.password")}
                                            </div>
                                            <div className="flex items-center justify-between gap-2">
                                                <p className="text-sm tracking-widest">••••••••</p>
                                                <button
                                                    onClick={() => setShowOwnPasswordDialog(true)}
                                                    className="text-xs font-medium text-primary hover:underline shrink-0"
                                                >
                                                    {t("pages.preferences.changePassword")}
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            )}

                            {/* Preferences Tab */}
                            {activeTab === 'preferences' && (
                                <div className="w-full">
                                    <div className="flex flex-col gap-6">
                                        <div className="flex flex-col">
                                            <div className="text-xs font-semibold text-muted-foreground mb-2">
                                                {t("pages.preferences.language")}
                                            </div>
                                            <div>
                                                <Select value={i18n.language} onChange={handleSelectedLangChange}>
                                                    {supportedLanguages.map((lng) => (
                                                        <option key={lng} value={lng}>
                                                            {languageNativeNames[lng] || lng}
                                                        </option>
                                                    ))}
                                                </Select>
                                            </div>
                                        </div>
                                        <div className="flex flex-col">
                                            <div className="text-xs font-semibold text-muted-foreground mb-2">
                                                {t("pages.preferences.theme")}
                                            </div>
                                            <div>
                                                <Select value={theme} onChange={handleThemeChange}>
                                                    {themes.map((t) => (
                                                        <option key={t} value={t}>
                                                            {t}
                                                        </option>
                                                    ))}
                                                </Select>
                                            </div>
                                        </div>
                                        <div className="flex flex-col">
                                            <div className="text-xs font-semibold text-muted-foreground mb-2">
                                                {t("pages.preferences.primaryColor")}
                                            </div>

                                            {/* Preset colors grid */}
                                            <div className="flex gap-2 mb-3">
                                                {PRESET_COLORS.map((color) => (
                                                    <button
                                                        key={color.value}
                                                        onClick={() => { setPrimaryColor(color.value); markPrefsChanged() }}
                                                        className="relative w-8 h-8 rounded-full border-2 transition-all hover:scale-110"
                                                        style={{
                                                            backgroundColor: color.value,
                                                            borderColor: primaryColor === color.value ? '#000' : 'transparent'
                                                        }}
                                                        title={color.name}
                                                    >
                                                        {primaryColor === color.value && (
                                                            <Check className="absolute inset-0 m-auto text-white" size={16} />
                                                        )}
                                                    </button>
                                                ))}
                                            </div>

                                            {/* Custom color picker */}
                                            <div className="flex items-center gap-3">
                                                <label className="text-sm text-muted-foreground">
                                                    {t("pages.preferences.customColor")}
                                                </label>
                                                <input
                                                    type="color"
                                                    value={primaryColor}
                                                    onChange={(e) => { setPrimaryColor(e.target.value); markPrefsChanged() }}
                                                    className="w-12 h-8 rounded border cursor-pointer"
                                                />
                                                <span className="text-sm font-mono text-muted-foreground">
                                                    {primaryColor.toUpperCase()}
                                                </span>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            )}

                            {/* API Keys Tab */}
                            {activeTab === 'apiKeys' && (
                                <div className="space-y-4">
                                    <div className="flex justify-between items-center">
                                        <p className="text-sm text-muted-foreground">
                                            {t("pages.preferences.apiKeyDescription")}
                                        </p>
                                        <Button onClick={() => setShowCreationDialog(true)}>
                                            <Plus size={16} />
                                            {t("pages.preferences.generateNewKey")}
                                        </Button>
                                    </div>

                                    {loading ? (
                                        <div className="text-center py-8">{t("common.loading")}</div>
                                    ) : apiKeys.length === 0 ? (
                                        <div className="p-8 text-center text-muted-foreground">
                                            {t("pages.preferences.noApiKeys")}
                                        </div>
                                    ) : (
                                        <div className="space-y-2">
                                            {apiKeys.map((key) => (
                                                <div key={key.id} className="p-4 border border-gray-200 dark:border-neutral-700 rounded-lg">
                                                    <div className="flex items-center justify-between">
                                                        <div className="flex-1">
                                                            <div className="flex items-center gap-2">
                                                                <div className="font-semibold">{key.name}</div>
                                                                <span className="text-xs bg-gray-100 dark:bg-neutral-800 px-2 py-1 rounded">
                                                                    {scopeLabel(key.scope)}
                                                                </span>
                                                                {isExpired(key.expires_at) && (
                                                                    <span className="text-xs bg-red-100 text-red-700 px-2 py-1 rounded">
                                                                        {t("pages.preferences.expired")}
                                                                    </span>
                                                                )}
                                                            </div>
                                                            <p className="text-sm text-muted-foreground font-mono">
                                                                {key.prefix}...
                                                            </p>
                                                            <div className="text-xs text-muted-foreground mt-1">
                                                                <span>{t("pages.preferences.created")}: {formatDate(key.created_at)}</span>
                                                                {key.last_used_at && (
                                                                    <span className="ml-4">
                                                                        {t("pages.preferences.lastUsed")}: {formatDate(key.last_used_at)}
                                                                    </span>
                                                                )}
                                                                {key.expires_at && (
                                                                    <span className="ml-4">
                                                                        {t("pages.preferences.expires")}: {formatDate(key.expires_at)}
                                                                    </span>
                                                                )}
                                                            </div>
                                                        </div>
                                                        <button
                                                            onClick={() => handleDeleteAPIKey(key.id)}
                                                            className="p-2 text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 rounded transition-colors"
                                                            title={t("actions.delete")}
                                                        >
                                                            <Trash2 size={18} />
                                                        </button>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    )}

                                    {oauthGrants.length > 0 && (
                                        <div className="space-y-2 pt-4">
                                            <h3 className="text-sm font-semibold">{t("pages.preferences.connectedApps")}</h3>
                                            {oauthGrants.map((grant) => (
                                                <div key={grant.id} className="p-4 border border-gray-200 dark:border-neutral-700 rounded-lg flex items-center justify-between">
                                                    <div className="flex-1 min-w-0">
                                                        <div className="flex items-center gap-2">
                                                            <div className="font-semibold truncate">{grant.client_name}</div>
                                                            <span className="text-xs bg-gray-100 dark:bg-neutral-800 px-2 py-1 rounded shrink-0">
                                                                {scopeLabel(grant.scope)}
                                                            </span>
                                                        </div>
                                                        <div className="text-xs text-muted-foreground mt-1">
                                                            <span>{t("pages.preferences.created")}: {formatDate(grant.created_at)}</span>
                                                            {grant.last_used_at && (
                                                                <span className="ml-4">
                                                                    {t("pages.preferences.lastUsed")}: {formatDate(grant.last_used_at)}
                                                                </span>
                                                            )}
                                                        </div>
                                                    </div>
                                                    <button
                                                        onClick={() => handleDeleteOAuthGrant(grant.id)}
                                                        className="p-2 text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 rounded transition-colors"
                                                        title={t("pages.preferences.disconnect")}
                                                    >
                                                        <Trash2 size={18} />
                                                    </button>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            )}

                            {activeTab === 'mcp' && <McpSettingsTab />}

                            {/* Users Tab */}
                            {activeTab === 'users' && isOwner && (
                                <div className="space-y-4">
                                    <div className="flex flex-wrap items-center justify-between gap-3">
                                        <div className="flex items-center gap-2">
                                            <h3 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                                                {t("pages.preferences.userList")}
                                            </h3>
                                            {!usersLoading && users.length > 0 && (
                                                <span className="inline-flex items-center justify-center min-w-6 h-6 px-2 rounded-full bg-neutral-100 dark:bg-neutral-800 text-xs font-medium text-muted-foreground tabular-nums">
                                                    {users.length}
                                                </span>
                                            )}
                                        </div>
                                        <Button onClick={() => setShowUserDialog(true)}>
                                            <Plus size={16} />
                                            {t("pages.preferences.createUser")}
                                        </Button>
                                    </div>

                                    {usersLoading ? (
                                        <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 divide-y divide-neutral-200 dark:divide-neutral-800 overflow-hidden">
                                            {[0, 1, 2].map((i) => (
                                                <div key={i} className="flex items-center gap-3 px-4 py-3.5">
                                                    <Skeleton className="w-10 h-10 rounded-full" />
                                                    <div className="flex-1 space-y-2">
                                                        <Skeleton className="h-4 w-32" />
                                                        <Skeleton className="h-3 w-48" />
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    ) : users.length === 0 ? (
                                        <div className="flex flex-col items-center justify-center gap-3 py-12 rounded-xl border border-dashed border-neutral-300 dark:border-neutral-700 text-center">
                                            <div className="w-12 h-12 rounded-full bg-neutral-100 dark:bg-neutral-800 flex items-center justify-center">
                                                <Users size={22} className="text-muted-foreground" />
                                            </div>
                                            <p className="text-sm text-muted-foreground">
                                                {t("pages.preferences.noUsers")}
                                            </p>
                                        </div>
                                    ) : (
                                        <ul className="rounded-xl border border-neutral-200 dark:border-neutral-800 divide-y divide-neutral-200 dark:divide-neutral-800 overflow-hidden bg-white dark:bg-neutral-900/40">
                                            {users.map((u) => {
                                                const isSelf = u.id === user?.id
                                                const roleLabel = u.role === 'owner'
                                                    ? t("pages.preferences.roleOwner")
                                                    : u.role === 'admin'
                                                    ? t("pages.preferences.roleAdmin")
                                                    : t("pages.preferences.roleUser")
                                                const roleClass = u.role === 'owner'
                                                    ? 'bg-purple-50 text-purple-700 ring-purple-600/20 dark:bg-purple-500/10 dark:text-purple-300 dark:ring-purple-400/30'
                                                    : u.role === 'admin'
                                                    ? 'bg-blue-50 text-blue-700 ring-blue-600/20 dark:bg-blue-500/10 dark:text-blue-300 dark:ring-blue-400/30'
                                                    : 'bg-neutral-50 text-neutral-600 ring-neutral-500/20 dark:bg-neutral-500/10 dark:text-neutral-300 dark:ring-neutral-400/30'
                                                return (
                                                    <li
                                                        key={u.id}
                                                        className="group flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-neutral-50 dark:hover:bg-neutral-800/50"
                                                    >
                                                        <div className="relative shrink-0">
                                                            <Avatar
                                                                name={u.name}
                                                                size={40}
                                                                className={u.disabled ? "opacity-40 grayscale" : ""}
                                                            />
                                                            <span
                                                                className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full ring-2 ring-white dark:ring-neutral-900 ${
                                                                    u.disabled ? 'bg-neutral-400' : 'bg-emerald-500'
                                                                }`}
                                                                title={u.disabled ? t("pages.preferences.disabled") : t("pages.preferences.active")}
                                                            />
                                                        </div>

                                                        <div className="min-w-0 flex-1">
                                                            <div className="flex items-center gap-2 min-w-0">
                                                                <span className={`truncate font-medium ${u.disabled ? 'text-muted-foreground' : 'text-neutral-900 dark:text-neutral-100'}`}>
                                                                    {u.name}
                                                                </span>
                                                                <span className={`shrink-0 inline-flex items-center rounded-md px-1.5 py-0.5 text-[11px] font-medium ring-1 ring-inset ${roleClass}`}>
                                                                    {roleLabel}
                                                                </span>
                                                                {u.disabled && (
                                                                    <span className="shrink-0 inline-flex items-center rounded-md px-1.5 py-0.5 text-[11px] font-medium ring-1 ring-inset bg-red-50 text-red-700 ring-red-600/20 dark:bg-red-500/10 dark:text-red-300 dark:ring-red-400/30">
                                                                        {t("pages.preferences.disabled")}
                                                                    </span>
                                                                )}
                                                            </div>
                                                            <div className="flex items-center gap-1.5 text-xs text-muted-foreground mt-0.5 min-w-0">
                                                                <span className="truncate">{u.email}</span>
                                                                <span className="hidden sm:inline shrink-0">·</span>
                                                                <span className="hidden sm:inline shrink-0">
                                                                    {t("pages.preferences.created")} {formatDate(u.created_at)}
                                                                </span>
                                                            </div>
                                                        </div>

                                                        {u.role !== 'owner' && !isSelf && (
                                                            <div className="flex items-center gap-0.5 shrink-0 sm:opacity-60 sm:group-hover:opacity-100 sm:focus-within:opacity-100 transition-opacity">
                                                                <button
                                                                    onClick={() => openPasswordDialog(u.id)}
                                                                    className="p-2 rounded-lg text-neutral-500 hover:text-neutral-900 hover:bg-neutral-100 dark:hover:text-neutral-100 dark:hover:bg-neutral-800 transition-colors"
                                                                    title={t("pages.preferences.changePassword")}
                                                                    aria-label={t("pages.preferences.changePassword")}
                                                                >
                                                                    <KeyRound size={16} />
                                                                </button>
                                                                {u.disabled ? (
                                                                    <button
                                                                        onClick={() => handleEnableUser(u.id)}
                                                                        className="p-2 rounded-lg text-neutral-500 hover:text-emerald-600 hover:bg-emerald-50 dark:hover:text-emerald-400 dark:hover:bg-emerald-500/10 transition-colors"
                                                                        title={t("pages.preferences.enableUser")}
                                                                        aria-label={t("pages.preferences.enableUser")}
                                                                    >
                                                                        <UserCheck size={16} />
                                                                    </button>
                                                                ) : (
                                                                    <button
                                                                        onClick={() => handleDisableUser(u.id)}
                                                                        className="p-2 rounded-lg text-neutral-500 hover:text-orange-600 hover:bg-orange-50 dark:hover:text-orange-400 dark:hover:bg-orange-500/10 transition-colors"
                                                                        title={t("pages.preferences.disableUser")}
                                                                        aria-label={t("pages.preferences.disableUser")}
                                                                    >
                                                                        <UserX size={16} />
                                                                    </button>
                                                                )}
                                                                <button
                                                                    onClick={() => handleDeleteUser(u.id)}
                                                                    className="p-2 rounded-lg text-neutral-500 hover:text-red-600 hover:bg-red-50 dark:hover:text-red-400 dark:hover:bg-red-500/10 transition-colors"
                                                                    title={t("actions.delete")}
                                                                    aria-label={t("actions.delete")}
                                                                >
                                                                    <Trash2 size={16} />
                                                                </button>
                                                            </div>
                                                        )}
                                                    </li>
                                                )
                                            })}
                                        </ul>
                                    )}
                                </div>
                            )}

                            {/* System Settings Tab */}
                            {activeTab === 'system' && isOwner && (
                                <RunnersSection />
                            )}
                        </div>
                        </div>
                </div>
            </div>

            {/* Change Own Password Dialog */}
            <Modal
                open={showOwnPasswordDialog}
                onOpenChange={setShowOwnPasswordDialog}
                title={t("pages.preferences.changePassword")}
            >
                        <div className="space-y-4">
                            <div className="space-y-2">
                                <label className="text-sm font-semibold">{t("pages.preferences.newPassword")}</label>
                                <input
                                    type="password"
                                    value={ownPasswordFormData.newPassword}
                                    onChange={(e) => setOwnPasswordFormData({ ...ownPasswordFormData, newPassword: e.target.value })}
                                    placeholder={t("pages.preferences.newPassword")}
                                    autoFocus
                                    className="w-full px-3 py-2 border rounded-md dark:bg-neutral-900 dark:border-neutral-700"
                                />
                            </div>

                            <div className="space-y-2">
                                <label className="text-sm font-semibold">{t("pages.preferences.confirmNewPassword")}</label>
                                <input
                                    type="password"
                                    value={ownPasswordFormData.confirmPassword}
                                    onChange={(e) => setOwnPasswordFormData({ ...ownPasswordFormData, confirmPassword: e.target.value })}
                                    placeholder={t("pages.preferences.confirmNewPassword")}
                                    className="w-full px-3 py-2 border rounded-md dark:bg-neutral-900 dark:border-neutral-700"
                                />
                            </div>

                            <div className="flex gap-2">
                                <Button className="flex-1" onClick={handleChangeOwnPassword} disabled={ownPasswordSaving}>
                                    {t("actions.save")}
                                </Button>
                                <Button
                                    variant="outline"
                                    onClick={() => {
                                        setShowOwnPasswordDialog(false)
                                        setOwnPasswordFormData({ newPassword: "", confirmPassword: "" })
                                    }}
                                    disabled={ownPasswordSaving}
                                >
                                    {t("actions.cancel")}
                                </Button>
                            </div>
                        </div>
            </Modal>

            {/* API Key Creation Dialog */}
            <Modal
                open={showCreationDialog}
                onOpenChange={setShowCreationDialog}
                title={t("pages.preferences.createNewKey")}
            >
                        {createdKey ? (
                            <div className="space-y-4">
                                <div className="bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded-lg p-4">
                                    <div className="flex gap-2 items-start">
                                        <AlertTriangle className="text-yellow-600 flex-shrink-0 mt-0.5" size={20} />
                                        <div className="text-sm text-yellow-800 dark:text-yellow-200">
                                            <strong>{t("pages.preferences.saveKeyWarning")}</strong>
                                        </div>
                                    </div>
                                </div>

                                <div className="space-y-2">
                                    <label className="text-sm font-semibold">{t("pages.preferences.yourApiKey")}</label>
                                    <div className="flex gap-2">
                                        <input
                                            type="text"
                                            value={createdKey}
                                            readOnly
                                            className="flex-1 px-3 py-2 border rounded-md font-mono text-sm bg-gray-50 dark:bg-neutral-900"
                                        />
                                        <Button
                                            size="icon"
                                            onClick={() => copyToClipboard(createdKey)}
                                            title={t("actions.copy")}
                                        >
                                            <Copy size={16} />
                                        </Button>
                                    </div>
                                </div>

                                <Button
                                    variant="outline"
                                    className="w-full"
                                    onClick={() => {
                                        setCreatedKey(null)
                                        setShowCreationDialog(false)
                                    }}
                                >
                                    {t("pages.preferences.done")}
                                </Button>
                            </div>
                        ) : (
                            <div className="space-y-4">
                                <div className="space-y-2">
                                    <label className="text-sm font-semibold">{t("pages.preferences.keyName")}</label>
                                    <input
                                        type="text"
                                        value={newKeyName}
                                        onChange={(e) => setNewKeyName(e.target.value)}
                                        placeholder={t("pages.preferences.keyNamePlaceholder")}
                                        className="w-full px-3 py-2 border rounded-md dark:bg-neutral-900 dark:border-neutral-700"
                                    />
                                </div>

                                <div className="space-y-2">
                                    <label className="text-sm font-semibold">
                                        {t("pages.preferences.expirationDate")}
                                    </label>
                                    <input
                                        type="date"
                                        value={newKeyExpiresAt}
                                        onChange={(e) => setNewKeyExpiresAt(e.target.value)}
                                        className="w-full px-3 py-2 border rounded-md dark:bg-neutral-900 dark:border-neutral-700"
                                    />
                                </div>

                                <div className="space-y-2">
                                    <label className="text-sm font-semibold">{t("pages.preferences.keyScope")}</label>
                                    <SelectField
                                        value={newKeyScope || FULL_ACCESS_OPTION}
                                        onChange={(value) => setNewKeyScope(value === FULL_ACCESS_OPTION ? "" : value as APIKeyScope)}
                                        aria-label={t("pages.preferences.keyScope")}
                                        options={[
                                            { value: "mcp:read", label: t("pages.preferences.scopeMcpRead") },
                                            { value: "mcp:write", label: t("pages.preferences.scopeMcpWrite") },
                                            { value: FULL_ACCESS_OPTION, label: t("pages.preferences.scopeFull") },
                                        ]}
                                    />
                                </div>

                                <div className="flex gap-2">
                                    <Button className="flex-1" onClick={handleCreateAPIKey}>
                                        {t("pages.preferences.createKey")}
                                    </Button>
                                    <Button variant="outline" onClick={() => setShowCreationDialog(false)}>
                                        {t("actions.cancel")}
                                    </Button>
                                </div>
                            </div>
                        )}
            </Modal>

            {/* Create User Dialog */}
            <Modal
                open={showUserDialog}
                onOpenChange={setShowUserDialog}
                title={t("pages.preferences.createUser")}
            >
                        <div className="space-y-4">
                            <div className="space-y-2">
                                <label className="text-sm font-semibold">{t("pages.preferences.userName")}</label>
                                <input
                                    type="text"
                                    value={userFormData.name}
                                    onChange={(e) => setUserFormData({ ...userFormData, name: e.target.value })}
                                    placeholder={t("form.username")}
                                    className="w-full px-3 py-2 border rounded-md dark:bg-neutral-900 dark:border-neutral-700"
                                />
                            </div>

                            <div className="space-y-2">
                                <label className="text-sm font-semibold">{t("pages.preferences.userEmail")}</label>
                                <input
                                    type="email"
                                    value={userFormData.email}
                                    onChange={(e) => setUserFormData({ ...userFormData, email: e.target.value })}
                                    placeholder={t("form.email")}
                                    className="w-full px-3 py-2 border rounded-md dark:bg-neutral-900 dark:border-neutral-700"
                                />
                            </div>

                            <div className="space-y-2">
                                <label className="text-sm font-semibold">{t("form.password")}</label>
                                <input
                                    type="password"
                                    value={userFormData.password}
                                    onChange={(e) => setUserFormData({ ...userFormData, password: e.target.value })}
                                    placeholder={t("form.password")}
                                    className="w-full px-3 py-2 border rounded-md dark:bg-neutral-900 dark:border-neutral-700"
                                />
                            </div>

                            <div className="space-y-2">
                                <label className="text-sm font-semibold">{t("form.comfirmPassword")}</label>
                                <input
                                    type="password"
                                    value={userFormData.confirmPassword}
                                    onChange={(e) => setUserFormData({ ...userFormData, confirmPassword: e.target.value })}
                                    placeholder={t("form.comfirmPassword")}
                                    className="w-full px-3 py-2 border rounded-md dark:bg-neutral-900 dark:border-neutral-700"
                                />
                            </div>

                            <div className="space-y-2">
                                <label className="text-sm font-semibold">{t("pages.preferences.userRole")}</label>
                                <Select
                                    value={userFormData.role}
                                    onChange={(e) => setUserFormData({ ...userFormData, role: e.target.value })}
                                >
                                    <option value="user">{t("pages.preferences.roleUser")}</option>
                                    <option value="admin">{t("pages.preferences.roleAdmin")}</option>
                                </Select>
                            </div>

                            <div className="flex gap-2">
                                <Button className="flex-1" onClick={handleCreateUser}>
                                    {t("actions.create")}
                                </Button>
                                <Button
                                    variant="outline"
                                    onClick={() => {
                                        setShowUserDialog(false)
                                        setUserFormData({ name: "", email: "", password: "", confirmPassword: "", role: "user" })
                                    }}
                                >
                                    {t("actions.cancel")}
                                </Button>
                            </div>
                        </div>
            </Modal>

            {/* Change Password Dialog */}
            <Modal
                open={showPasswordDialog}
                onOpenChange={setShowPasswordDialog}
                title={t("pages.preferences.changePassword")}
            >
                        <div className="space-y-4">
                            <div className="space-y-2">
                                <label className="text-sm font-semibold">{t("pages.preferences.newPassword")}</label>
                                <input
                                    type="password"
                                    value={passwordFormData.newPassword}
                                    onChange={(e) => setPasswordFormData({ ...passwordFormData, newPassword: e.target.value })}
                                    placeholder={t("pages.preferences.newPassword")}
                                    className="w-full px-3 py-2 border rounded-md dark:bg-neutral-900 dark:border-neutral-700"
                                />
                            </div>

                            <div className="space-y-2">
                                <label className="text-sm font-semibold">{t("pages.preferences.confirmNewPassword")}</label>
                                <input
                                    type="password"
                                    value={passwordFormData.confirmPassword}
                                    onChange={(e) => setPasswordFormData({ ...passwordFormData, confirmPassword: e.target.value })}
                                    placeholder={t("pages.preferences.confirmNewPassword")}
                                    className="w-full px-3 py-2 border rounded-md dark:bg-neutral-900 dark:border-neutral-700"
                                />
                            </div>

                            <div className="flex gap-2">
                                <Button className="flex-1" onClick={handleChangePassword}>
                                    {t("actions.save")}
                                </Button>
                                <Button
                                    variant="outline"
                                    onClick={() => {
                                        setShowPasswordDialog(false)
                                        setPasswordFormData({ userId: "", newPassword: "", confirmPassword: "" })
                                    }}
                                >
                                    {t("actions.cancel")}
                                </Button>
                            </div>
                        </div>
            </Modal>
        </>
    )
}

export default AccountSettingsPage
