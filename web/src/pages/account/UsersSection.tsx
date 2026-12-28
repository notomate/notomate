import { FormEvent, useState } from "react"
import { useTranslation } from "react-i18next"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { KeyRound, Link2, Plus, UserCheck, UserX } from "lucide-react"
import { AdminUser, createResetLink, createUser, deleteUser, disableUser, enableUser, listUsers, updateUserPassword } from "@/api/admin"
import Avatar from "@/components/avatar/Avatar"
import LoadError from "@/components/loaderror/LoadError"
import DeleteIconButton from "@/components/settings/DeleteIconButton"
import PasswordDialog from "@/components/settings/PasswordDialog"
import SettingsCard from "@/components/settings/SettingsCard"
import StatusBadge from "@/components/settings/StatusBadge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Modal } from "@/components/ui/modal"
import { SelectField } from "@/components/ui/select-field"
import { Skeleton } from "@/components/ui/skeleton"
import { formatApiDate } from "@/lib/format-date"
import { cn } from "@/lib/utils"
import { copyText } from "@/lib/clipboard"
import { toast } from "@/stores/toast"

const actionClass = "p-2.5 rounded-lg text-neutral-500 dark:text-neutral-400 hover:text-heading hover:bg-neutral-100 dark:hover:bg-neutral-700 focus-visible:ring-2 focus-visible:ring-primary/50 transition-colors disabled:opacity-50"

const CreateUserDialog = ({ onCreated, onClose }: { onCreated: () => void; onClose: () => void }) => {
    const { t } = useTranslation()
    const [form, setForm] = useState({ name: "", email: "", password: "", confirmPassword: "", role: "user" })
    const set = (change: Partial<typeof form>) => setForm((current) => ({ ...current, ...change }))

    const createMutation = useMutation({
        mutationFn: () => createUser({
            name: form.name.trim(),
            email: form.email.trim(),
            password: form.password,
            role: form.role,
        }),
        onSuccess: () => {
            toast.success(t("messages.userCreated"))
            onCreated()
            onClose()
        },
        onError: () => toast.error(t("messages.userCreateFailed")),
    })

    const handleSubmit = (e: FormEvent) => {
        e.preventDefault()
        const problem = !form.name.trim() ? t("messages.userNameRequired")
            : !form.email.trim() ? t("messages.userEmailRequired")
                : !form.password ? t("messages.userPasswordRequired")
                    : form.password !== form.confirmPassword ? t("messages.passwordMismatch")
                        : null
        if (problem) {
            toast.error(problem)
            return
        }
        createMutation.mutate()
    }

    return (
        <Modal
            open
            onOpenChange={(open) => { if (!open) onClose() }}
            title={t("pages.preferences.createUser")}
            className="max-h-[90dvh] overflow-y-auto"
        >
            <form className="space-y-4" onSubmit={handleSubmit}>
                <div className="space-y-2">
                    <Label htmlFor="user-name">{t("pages.preferences.userName")}</Label>
                    <Input id="user-name" autoFocus autoComplete="off" value={form.name} onChange={(e) => set({ name: e.target.value })} />
                </div>
                <div className="space-y-2">
                    <Label htmlFor="user-email">{t("pages.preferences.userEmail")}</Label>
                    <Input id="user-email" type="email" autoComplete="off" value={form.email} onChange={(e) => set({ email: e.target.value })} />
                </div>
                <div className="space-y-2">
                    <Label htmlFor="user-password">{t("form.password")}</Label>
                    <Input
                        id="user-password"
                        type="password"
                        autoComplete="new-password"
                        value={form.password}
                        onChange={(e) => set({ password: e.target.value })}
                    />
                </div>
                <div className="space-y-2">
                    <Label htmlFor="user-password-confirm">{t("form.comfirmPassword")}</Label>
                    <Input
                        id="user-password-confirm"
                        type="password"
                        autoComplete="new-password"
                        value={form.confirmPassword}
                        onChange={(e) => set({ confirmPassword: e.target.value })}
                    />
                </div>
                <div className="space-y-2">
                    <Label>{t("pages.preferences.userRole")}</Label>
                    <SelectField
                        value={form.role}
                        onChange={(role) => set({ role })}
                        aria-label={t("pages.preferences.userRole")}
                        className="h-10 rounded-xl text-sm dark:bg-neutral-800"
                        options={[
                            { value: "user", label: t("pages.preferences.roleUser") },
                            { value: "admin", label: t("pages.preferences.roleAdmin") },
                        ]}
                    />
                </div>
                <div className="flex gap-2">
                    <Button type="submit" className="flex-1" disabled={createMutation.isPending}>{t("actions.create")}</Button>
                    <Button type="button" variant="outline" onClick={onClose}>{t("actions.cancel")}</Button>
                </div>
            </form>
        </Modal>
    )
}

const ResetLinkDialog = ({ user, onClose }: { user: AdminUser; onClose: () => void }) => {
    const { t, i18n } = useTranslation()
    const { data, isError } = useQuery({
        queryKey: ["resetLink", user.id],
        queryFn: () => createResetLink(user.id),
        // Each opening makes its own link; none is kept.
        gcTime: 0,
        staleTime: Infinity,
        retry: false,
    })
    // After the #, so the token never reaches a server log.
    const link = data ? `${window.location.origin}/reset-password#${data.token}` : ""

    const handleCopy = () => copyText(link).then(
        () => toast.success(t("messages.copied")),
        () => toast.error(t("messages.copyFailed")),
    )

    return (
        <Modal open onOpenChange={(open) => { if (!open) onClose() }} title={t("passwordReset.createLink")}>
            <div className="space-y-4">
                {isError ? <p className="text-sm text-red-600 dark:text-red-400">{t("passwordReset.linkFailed")}</p> : data ? (
                    <>
                        <p className="-mt-2 text-sm text-muted-foreground break-words">
                            {t("passwordReset.linkHint", {
                                name: `${user.name} (${user.email})`,
                                date: new Date(data.expires_at).toLocaleString(i18n.language, { dateStyle: "medium", timeStyle: "short" }),
                            })}
                        </p>
                        <Input readOnly value={link} aria-label={t("passwordReset.createLink")} onFocus={(e) => e.target.select()} />
                    </>
                ) : <Skeleton className="h-10 w-full" />}
                <div className="flex gap-2">
                    <Button className="flex-1" onClick={handleCopy} disabled={!link}>{t("actions.copy")}</Button>
                    <Button variant="outline" onClick={onClose}>{t("actions.close")}</Button>
                </div>
            </div>
        </Modal>
    )
}

const UsersSection = ({ currentUserId }: { currentUserId: string }) => {
    const { t, i18n } = useTranslation()
    const queryClient = useQueryClient()
    const [showCreateDialog, setShowCreateDialog] = useState(false)
    const [resetLinkUser, setResetLinkUser] = useState<AdminUser | null>(null)
    const [passwordUser, setPasswordUser] = useState<AdminUser | null>(null)

    const { data: users = [], isPending, isError, refetch } = useQuery({ queryKey: ['adminUsers'], queryFn: listUsers })
    const refresh = () => queryClient.invalidateQueries({ queryKey: ['adminUsers'] })

    const toggleMutation = useMutation({
        mutationFn: (user: AdminUser) => user.disabled ? enableUser(user.id) : disableUser(user.id),
        onSuccess: (_, user) => {
            toast.success(user.disabled ? t("messages.userEnabled") : t("messages.userDisabled"))
            refresh()
        },
        onError: () => toast.error(t("messages.userUpdateFailed")),
    })

    const deleteMutation = useMutation({
        mutationFn: (user: AdminUser) => deleteUser(user.id),
        onSuccess: () => {
            toast.success(t("messages.userDeleted"))
            refresh()
        },
        onError: () => toast.error(t("messages.userDeleteFailed")),
    })
    const isBusy = toggleMutation.isPending || deleteMutation.isPending

    // Names the user, so a click on the wrong row is noticed in time.
    const confirmFor = (user: AdminUser, message: string) => confirm(`${user.name} (${user.email})\n\n${message}`)

    const handleSavePassword = async (password: string) => {
        if (!passwordUser) return false
        try {
            await updateUserPassword(passwordUser.id, { password })
            toast.success(t("messages.userUpdated"))
            return true
        } catch {
            toast.error(t("messages.userUpdateFailed"))
            return false
        }
    }

    return (
        <SettingsCard
            title={
                <span className="flex items-center gap-2">
                    {t("pages.preferences.userManagement")}
                    {users.length > 0 && <StatusBadge>{users.length}</StatusBadge>}
                </span>
            }
            action={
                <Button onClick={() => setShowCreateDialog(true)}>
                    <Plus size={16} />
                    {t("pages.preferences.createUser")}
                </Button>
            }
        >
            {isPending ? (
                <div className="space-y-4">
                    {[0, 1, 2].map((i) => (
                        <div key={i} className="flex items-center gap-3">
                            <Skeleton className="w-10 h-10 rounded-full" />
                            <div className="flex-1 space-y-2">
                                <Skeleton className="h-4 w-32" />
                                <Skeleton className="h-3 w-48" />
                            </div>
                        </div>
                    ))}
                </div>
            ) : isError ? (
                <LoadError message={t("messages.userLoadFailed")} onRetry={() => refetch()} />
            ) : users.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">{t("pages.preferences.noUsers")}</p>
            ) : (
                <div className="flex flex-col divide-y divide-neutral-200 dark:divide-neutral-700">
                    {users.map((u) => (
                        <div key={u.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-3 first:pt-0 last:pb-0">
                            <Avatar name={u.name} avatarUrl={u.avatar_url} size={40} className={u.disabled ? "opacity-40 grayscale" : ""} />
                            <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-2">
                                    <span className={cn("truncate font-medium", u.disabled ? "text-muted-foreground" : "text-heading")}>{u.name}</span>
                                    <StatusBadge tone={u.role === 'owner' ? "accent" : u.role === 'admin' ? "info" : "neutral"}>
                                        {u.role === 'owner' ? t("pages.preferences.roleOwner")
                                            : u.role === 'admin' ? t("pages.preferences.roleAdmin")
                                                : t("pages.preferences.roleUser")}
                                    </StatusBadge>
                                    {u.disabled && <StatusBadge tone="danger">{t("pages.preferences.disabled")}</StatusBadge>}
                                </div>
                                <div className="flex items-center gap-1.5 mt-0.5 text-xs text-muted-foreground">
                                    <span className="truncate">{u.email}</span>
                                    {u.created_at && (
                                        <span className="hidden sm:inline shrink-0">
                                            · {t("pages.preferences.created")} {formatApiDate(u.created_at, i18n.language)}
                                        </span>
                                    )}
                                </div>
                            </div>

                            {/* On phones the actions get their own line, so names aren't cut short. */}
                            {u.role !== 'owner' && u.id !== currentUserId && (
                                <div className="basis-full sm:basis-auto flex items-center justify-end shrink-0">
                                    <button
                                        type="button"
                                        onClick={() => setResetLinkUser(u)}
                                        className={actionClass}
                                        title={t("passwordReset.createLink")}
                                        aria-label={t("passwordReset.createLink")}
                                    >
                                        <Link2 size={16} />
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setPasswordUser(u)}
                                        className={actionClass}
                                        title={t("pages.preferences.changePassword")}
                                        aria-label={t("pages.preferences.changePassword")}
                                    >
                                        <KeyRound size={16} />
                                    </button>
                                    <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() => {
                                            const message = u.disabled ? t("pages.preferences.enableUserConfirm") : t("pages.preferences.disableUserConfirm")
                                            if (confirmFor(u, message)) toggleMutation.mutate(u)
                                        }}
                                        className={actionClass}
                                        title={u.disabled ? t("pages.preferences.enableUser") : t("pages.preferences.disableUser")}
                                        aria-label={u.disabled ? t("pages.preferences.enableUser") : t("pages.preferences.disableUser")}
                                    >
                                        {u.disabled ? <UserCheck size={16} /> : <UserX size={16} />}
                                    </button>
                                    <DeleteIconButton
                                        label={t("actions.delete")}
                                        disabled={isBusy}
                                        onClick={() => {
                                            if (confirmFor(u, t("pages.preferences.deleteUserConfirm"))) deleteMutation.mutate(u)
                                        }}
                                    />
                                </div>
                            )}
                        </div>
                    ))}
                </div>
            )}

            {showCreateDialog && <CreateUserDialog onCreated={refresh} onClose={() => setShowCreateDialog(false)} />}
            {resetLinkUser && <ResetLinkDialog user={resetLinkUser} onClose={() => setResetLinkUser(null)} />}
            {passwordUser && (
                <PasswordDialog
                    account={`${passwordUser.name} (${passwordUser.email})`}
                    onSave={handleSavePassword}
                    onClose={() => setPasswordUser(null)}
                />
            )}
        </SettingsCard>
    )
}

export default UsersSection
