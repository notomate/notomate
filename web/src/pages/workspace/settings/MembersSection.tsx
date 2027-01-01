import { FormEvent, useState } from "react"
import { Link, useNavigate } from "react-router-dom"
import { useTranslation } from "react-i18next"
import { useMutation } from "@tanstack/react-query"
import { UserPlus, X } from "lucide-react"
import { inviteMember, removeMember, updateMemberRole, type WorkspaceMember } from "@/api/workspace"
import Avatar from "@/components/avatar/Avatar"
import LoadError from "@/components/loaderror/LoadError"
import SettingsCard from "@/components/settings/SettingsCard"
import StatusBadge from "@/components/settings/StatusBadge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { SelectField } from "@/components/ui/select-field"
import { Skeleton } from "@/components/ui/skeleton"
import { requestErrorMessage } from "@/lib/request-error"
import { useCurrentUserStore } from "@/stores/current-user"
import { toast } from "@/stores/toast"
import { useWorkspaceStore } from "@/stores/workspace"

type EditableRole = "admin" | "user"

interface MembersSectionProps {
    workspaceId: string
    /** The signed-in user's role in this workspace, once known. */
    currentRole?: WorkspaceMember['role']
    members: WorkspaceMember[]
    isPending: boolean
    isError: boolean
    onRefetch: () => void
}

const MembersSection = ({ workspaceId, currentRole, members, isPending, isError, onRefetch }: MembersSectionProps) => {
    const { t } = useTranslation()
    const navigate = useNavigate()
    const { user } = useCurrentUserStore()
    const { fetchWorkspaces } = useWorkspaceStore()
    const [showInviteForm, setShowInviteForm] = useState(false)
    const [inviteEmail, setInviteEmail] = useState("")
    const [inviteRole, setInviteRole] = useState<EditableRole>("user")

    const isOwnerOrAdmin = currentRole === 'owner' || currentRole === 'admin'
    const roleOptions = [
        { value: "user", label: t("pages.settings.user") },
        { value: "admin", label: t("pages.settings.admin") },
    ]
    const handleError = (error: unknown) => toast.error(requestErrorMessage(error, t("messages.settingsUpdateFailed")))

    const inviteMutation = useMutation({
        mutationFn: () => inviteMember(workspaceId, { email: inviteEmail.trim(), role: inviteRole }),
        onSuccess: () => {
            toast.success(t("pages.settings.memberInvited"))
            setInviteEmail("")
            setInviteRole("user")
            setShowInviteForm(false)
            onRefetch()
        },
        onError: handleError,
    })

    const roleMutation = useMutation({
        mutationFn: ({ userId, role }: { userId: string; role: EditableRole }) => updateMemberRole(workspaceId, userId, { role }),
        onSuccess: () => {
            toast.success(t("pages.settings.memberRoleUpdated"))
            onRefetch()
        },
        onError: handleError,
    })

    const removeMutation = useMutation({
        mutationFn: (userId: string) => removeMember(workspaceId, userId),
        onSuccess: (_, userId) => {
            if (userId === user?.id) {
                toast.success(t("pages.settings.leftWorkspace"))
                navigate("/")
                return fetchWorkspaces()
            }
            toast.success(t("pages.settings.memberRemoved"))
            onRefetch()
        },
        onError: handleError,
    })

    const handleInvite = (e: FormEvent) => {
        e.preventDefault()
        if (inviteEmail.trim()) inviteMutation.mutate()
    }

    const handleRemove = (member: WorkspaceMember, isSelf: boolean) => {
        const message = isSelf
            ? t("pages.settings.confirmLeaveWorkspace")
            : `${member.user_name} (${member.user_email})\n\n${t("pages.settings.confirmRemoveMember")}`
        if (confirm(message)) removeMutation.mutate(member.user_id)
    }

    return (
        <SettingsCard
            title={
                <span className="flex items-center gap-2">
                    {t("pages.settings.members")}
                    {members.length > 0 && <StatusBadge>{members.length}</StatusBadge>}
                </span>
            }
            action={isOwnerOrAdmin && (
                <Button variant="outline" aria-expanded={showInviteForm} onClick={() => setShowInviteForm(!showInviteForm)}>
                    {showInviteForm ? <X size={16} /> : <UserPlus size={16} />}
                    {showInviteForm ? t("actions.cancel") : t("pages.settings.inviteMember")}
                </Button>
            )}
        >
            {showInviteForm && isOwnerOrAdmin && (
                <form className="flex flex-col sm:flex-row gap-2 p-3 rounded-xl bg-neutral-100 dark:bg-neutral-900" onSubmit={handleInvite}>
                    <Input
                        type="email"
                        autoFocus
                        className="flex-1 min-w-0"
                        aria-label={t("pages.settings.email")}
                        placeholder={t("pages.settings.inviteMemberPlaceholder")}
                        value={inviteEmail}
                        onChange={(e) => setInviteEmail(e.target.value)}
                    />
                    <div className="flex gap-2">
                        <SelectField
                            value={inviteRole}
                            onChange={(role) => setInviteRole(role as EditableRole)}
                            aria-label={t("pages.settings.role")}
                            className="flex-1 sm:w-32 h-10 rounded-xl text-sm dark:bg-neutral-800"
                            options={roleOptions}
                        />
                        <Button type="submit" className="shrink-0" disabled={inviteMutation.isPending || !inviteEmail.trim()}>
                            {t("pages.settings.inviteMember")}
                        </Button>
                    </div>
                </form>
            )}

            {isPending ? (
                <div className="space-y-3">
                    <Skeleton className="h-10 w-full" />
                    <Skeleton className="h-10 w-full" />
                </div>
            ) : isError ? (
                <LoadError onRetry={onRefetch} />
            ) : (
                <div className="flex flex-col divide-y divide-neutral-200 dark:divide-neutral-700">
                    {members.map((member) => {
                        const isSelf = member.user_id === user?.id
                        // As the API enforces: the owner stays, and only the owner manages admins.
                        const canManage = !isSelf && (
                            currentRole === 'owner' ? member.role !== 'owner' : currentRole === 'admin' && member.role === 'user'
                        )
                        const canRemove = canManage || (isSelf && member.role !== 'owner')

                        return (
                            <div key={member.user_id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3 first:pt-0 last:pb-0">
                                <Avatar name={member.user_name} avatarUrl={member.user_avatar_url} size={36} />
                                <div className="flex-1 min-w-0">
                                    <div className="flex items-center gap-2">
                                        <Link to={`/users/${member.user_id}`} title={t("common.filterByCreator")} className="truncate font-medium text-heading hover:underline">{member.user_name}</Link>
                                        {isSelf && <StatusBadge>{t("pages.settings.you")}</StatusBadge>}
                                    </div>
                                    <div className="truncate text-sm text-muted-foreground">{member.user_email}</div>
                                </div>
                                {!canManage && (
                                    <span className="shrink-0 text-sm text-muted-foreground">{t(`pages.settings.${member.role}`)}</span>
                                )}
                                {/* On phones the controls get their own line, so names aren't cut short. */}
                                {(canManage || canRemove) && (
                                    <div className="basis-full sm:basis-auto flex items-center justify-end gap-2">
                                        {canManage && (
                                            <SelectField
                                                value={member.role}
                                                onChange={(role) => roleMutation.mutate({ userId: member.user_id, role: role as EditableRole })}
                                                aria-label={`${t("pages.settings.role")}: ${member.user_name}`}
                                                className="w-32 h-9 rounded-lg text-sm"
                                                options={roleOptions}
                                            />
                                        )}
                                        {canRemove && (
                                            <Button
                                                variant="ghost"
                                                className="h-9 px-3 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20"
                                                disabled={removeMutation.isPending}
                                                onClick={() => handleRemove(member, isSelf)}
                                            >
                                                {isSelf ? t("pages.settings.leaveWorkspace") : t("pages.settings.removeMember")}
                                            </Button>
                                        )}
                                    </div>
                                )}
                            </div>
                        )
                    })}
                </div>
            )}
        </SettingsCard>
    )
}

export default MembersSection
