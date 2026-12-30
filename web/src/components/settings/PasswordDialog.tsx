import { FormEvent, useState } from "react"
import { useTranslation } from "react-i18next"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Modal } from "@/components/ui/modal"
import { toast } from "@/stores/toast"

interface PasswordDialogProps {
    /** Whose password this sets, shown under the title. */
    account: string
    /** Ask for the current password too, as when people change their own. */
    askCurrent?: boolean
    title?: string
    /** Resolves to true when the password was changed. */
    onSave: (password: string, currentPassword: string) => Promise<boolean>
    onClose: () => void
}

/** Mount it to open it, so the typed passwords are gone once it closes. */
const PasswordDialog = ({ account, askCurrent = false, title, onSave, onClose }: PasswordDialogProps) => {
    const { t } = useTranslation()
    const [current, setCurrent] = useState("")
    const [password, setPassword] = useState("")
    const [confirmation, setConfirmation] = useState("")
    const [saving, setSaving] = useState(false)

    const handleSubmit = async (e: FormEvent) => {
        e.preventDefault()
        if (!password || (askCurrent && !current)) {
            toast.error(t("messages.userPasswordRequired"))
            return
        }
        if (password !== confirmation) {
            toast.error(t("messages.passwordMismatch"))
            return
        }
        setSaving(true)
        const saved = await onSave(password, current)
        setSaving(false)
        if (saved) onClose()
    }

    return (
        <Modal open onOpenChange={(open) => { if (!open && !saving) onClose() }} title={title ?? t("pages.preferences.changePassword")}>
            <form className="space-y-4" onSubmit={handleSubmit}>
                <p className="-mt-2 text-sm text-muted-foreground break-words">{account}</p>
                {askCurrent && (
                    <div className="space-y-2">
                        <Label htmlFor="current-password">{t("pages.preferences.currentPassword")}</Label>
                        <Input
                            id="current-password"
                            type="password"
                            autoComplete="current-password"
                            autoFocus
                            value={current}
                            onChange={(e) => setCurrent(e.target.value)}
                        />
                    </div>
                )}
                <div className="space-y-2">
                    <Label htmlFor="new-password">{t("pages.preferences.newPassword")}</Label>
                    <Input
                        id="new-password"
                        type="password"
                        autoComplete="new-password"
                        autoFocus={!askCurrent}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                    />
                </div>
                <div className="space-y-2">
                    <Label htmlFor="confirm-password">{t("pages.preferences.confirmNewPassword")}</Label>
                    <Input
                        id="confirm-password"
                        type="password"
                        autoComplete="new-password"
                        value={confirmation}
                        onChange={(e) => setConfirmation(e.target.value)}
                    />
                </div>
                <div className="flex gap-2">
                    <Button type="submit" className="flex-1" disabled={saving}>{t("actions.save")}</Button>
                    <Button type="button" variant="outline" onClick={onClose} disabled={saving}>{t("actions.cancel")}</Button>
                </div>
            </form>
        </Modal>
    )
}

export default PasswordDialog
