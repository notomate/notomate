import { isAxiosError } from "axios"
import { ChangeEvent, FormEvent, useRef, useState } from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { listIdentities } from "@/api/identity"
import { changePassword, removeAvatar, updateEmail, uploadAvatar, type User } from "@/api/user"
import Avatar from "@/components/avatar/Avatar"
import PasswordDialog from "@/components/settings/PasswordDialog"
import SettingsCard from "@/components/settings/SettingsCard"
import SettingsRow from "@/components/settings/SettingsRow"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { requestErrorMessage } from "@/lib/request-error"
import { useCurrentUserStore } from "@/stores/current-user"
import { toast } from "@/stores/toast"
import LinkedAccountsCard from "./LinkedAccountsCard"

const MAX_AVATAR_BYTES = 5 * 1024 * 1024

const AccountSection = ({ user }: { user: User }) => {
    const { t } = useTranslation()
    const { fetchUser } = useCurrentUserStore()
    const queryClient = useQueryClient()
    // People who signed up through another service have no password yet.
    const { data: identities } = useQuery({ queryKey: ["identities", user.id], queryFn: () => listIdentities(user.id) })
    const hasPassword = identities?.has_password ?? true
    const passwordAction = hasPassword ? t("pages.preferences.changePassword") : t("signInProviders.setPassword")
    const avatarInputRef = useRef<HTMLInputElement>(null)
    const [avatarBusy, setAvatarBusy] = useState(false)
    /** The email being typed, or null when it isn't being edited. */
    const [emailDraft, setEmailDraft] = useState<string | null>(null)
    const [emailSaving, setEmailSaving] = useState(false)
    const [showPasswordDialog, setShowPasswordDialog] = useState(false)

    const handleAvatarChange = async (e: ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0]
        e.target.value = ""
        if (!file) return

        if (!file.type.startsWith("image/")) {
            toast.error(t("messages.avatarInvalidType"))
            return
        }
        if (file.size > MAX_AVATAR_BYTES) {
            toast.error(t("messages.avatarTooLarge"))
            return
        }

        setAvatarBusy(true)
        try {
            await uploadAvatar(user.id, file)
            await fetchUser()
            toast.success(t("messages.avatarUploaded"))
        } catch {
            toast.error(t("messages.avatarUploadFailed"))
        } finally {
            setAvatarBusy(false)
        }
    }

    const handleRemoveAvatar = async () => {
        setAvatarBusy(true)
        try {
            await removeAvatar(user.id)
            await fetchUser()
            toast.success(t("messages.avatarRemoved"))
        } catch {
            toast.error(t("messages.avatarRemoveFailed"))
        } finally {
            setAvatarBusy(false)
        }
    }

    const handleSaveEmail = async (e: FormEvent) => {
        e.preventDefault()
        const email = emailDraft?.trim()
        if (!email) {
            toast.error(t("messages.userEmailRequired"))
            return
        }
        if (email === user.email) {
            setEmailDraft(null)
            return
        }

        setEmailSaving(true)
        try {
            await updateEmail(user.id, email)
            await fetchUser()
            setEmailDraft(null)
            toast.success(t("messages.emailUpdated"))
        } catch (error) {
            toast.error(requestErrorMessage(error, t("messages.emailUpdateFailed")))
        } finally {
            setEmailSaving(false)
        }
    }

    const handleSavePassword = async (password: string, currentPassword: string) => {
        try {
            await changePassword(user.id, currentPassword, password)
            toast.success(t("messages.passwordUpdated"))
            queryClient.invalidateQueries({ queryKey: ["identities", user.id] })
            return true
        } catch (error) {
            const status = isAxiosError(error) ? error.response?.status : undefined
            if (status === 403) toast.error(t("messages.currentPasswordIncorrect"))
            else if (status === 429) toast.error(t("messages.tooManyAttempts"))
            else toast.error(t("messages.passwordUpdateFailed"))
            return false
        }
    }

    return (
        <>
            <SettingsCard title={t("menu.user")}>
                <div className="flex items-center gap-4">
                    <Avatar name={user.name} avatarUrl={user.avatar_url} size={64} />
                    <div className="min-w-0 flex flex-col gap-2">
                        <div className="font-medium text-heading truncate">{user.name}</div>
                        <div className="flex flex-wrap gap-2">
                            <Button size="sm" variant="outline" disabled={avatarBusy} onClick={() => avatarInputRef.current?.click()}>
                                {t("pages.preferences.changeAvatar")}
                            </Button>
                            {user.avatar_url && (
                                <Button
                                    size="sm"
                                    variant="ghost"
                                    className="text-red-600 dark:text-red-400"
                                    disabled={avatarBusy}
                                    onClick={handleRemoveAvatar}
                                >
                                    {t("pages.preferences.removeAvatar")}
                                </Button>
                            )}
                        </div>
                        <input
                            ref={avatarInputRef}
                            type="file"
                            accept="image/png,image/jpeg,image/gif,image/webp"
                            className="hidden"
                            onChange={handleAvatarChange}
                        />
                    </div>
                </div>

                <div className="border-t border-neutral-200 dark:border-neutral-700 pt-4 divide-y divide-neutral-200 dark:divide-neutral-700">
                    <SettingsRow label={t("form.email")}>
                        {emailDraft !== null ? (
                            <form className="flex flex-wrap items-center gap-2" onSubmit={handleSaveEmail}>
                                <Input
                                    type="email"
                                    aria-label={t("form.email")}
                                    autoComplete="email"
                                    autoFocus
                                    value={emailDraft}
                                    onChange={(e) => setEmailDraft(e.target.value)}
                                    onKeyDown={(e) => { if (e.key === "Escape") setEmailDraft(null) }}
                                    className="flex-1 basis-56 w-auto min-w-0"
                                />
                                <Button type="submit" disabled={emailSaving}>{t("actions.save")}</Button>
                                <Button type="button" variant="outline" disabled={emailSaving} onClick={() => setEmailDraft(null)}>
                                    {t("actions.cancel")}
                                </Button>
                            </form>
                        ) : (
                            <div className="flex items-center justify-between gap-3">
                                <span className="min-w-0 text-sm break-words">{user.email}</span>
                                <Button size="sm" variant="outline" className="shrink-0" onClick={() => setEmailDraft(user.email)}>
                                    {t("pages.preferences.changeEmail")}
                                </Button>
                            </div>
                        )}
                    </SettingsRow>
                    <SettingsRow label={t("form.password")}>
                        <div className="flex items-center justify-between gap-3">
                            {hasPassword
                                ? <span className="text-sm tracking-widest" aria-hidden>••••••••</span>
                                : <span className="text-sm text-muted-foreground">{t("signInProviders.noPassword")}</span>}
                            <Button size="sm" variant="outline" className="shrink-0" onClick={() => setShowPasswordDialog(true)}>
                                {passwordAction}
                            </Button>
                        </div>
                    </SettingsRow>
                </div>

                {showPasswordDialog && (
                    <PasswordDialog askCurrent={hasPassword} title={passwordAction} account={user.email} onSave={handleSavePassword} onClose={() => setShowPasswordDialog(false)} />
                )}
            </SettingsCard>
            <LinkedAccountsCard userId={user.id} />
        </>
    )
}

export default AccountSection
