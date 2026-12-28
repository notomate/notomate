import { FormEvent, useState } from "react"
import { Link, useLocation, useNavigate } from "react-router-dom"
import { useMutation } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { Loader2 } from "lucide-react"
import { resetPassword } from "@/api/auth"
import logo from "@/assets/app.svg"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import useDocumentTitle from "@/hooks/use-document-title"
import { useCurrentUserStore } from "@/stores/current-user"
import { toast } from "@/stores/toast"

const ResetPasswordForm = ({ token }: { token: string }) => {
    const { t } = useTranslation()
    const navigate = useNavigate()
    const { resetCurrentUser } = useCurrentUserStore()
    const [password, setPassword] = useState("")
    const [confirmation, setConfirmation] = useState("")

    useDocumentTitle(t("passwordReset.title"))

    const resetMutation = useMutation({
        mutationFn: () => resetPassword(token, password),
        onSuccess: () => {
            // It may have been this browser's account, whose session just ended.
            resetCurrentUser()
            toast.success(t("passwordReset.done"))
            navigate("/signin", { replace: true })
        },
        onError: (error: { response?: { status?: number } }) => {
            if (error.response?.status === 403) return // shown on the page
            toast.error(t(error.response?.status === 429 ? "messages.tooManyAttempts" : "messages.passwordUpdateFailed"))
        },
    })
    const isInvalid = !token || resetMutation.error?.response?.status === 403

    const handleSubmit = (e: FormEvent) => {
        e.preventDefault()
        if (password !== confirmation) {
            toast.error(t("messages.passwordMismatch"))
            return
        }
        resetMutation.mutate()
    }

    return (
        <main className="min-h-dvh flex items-center justify-center p-6 bg-neutral-50 dark:bg-neutral-950">
            <div className="w-full max-w-sm space-y-6">
                <img src={logo} className="w-12 h-12 dark:invert" alt="Notomate" />
                <h1 className="text-2xl font-bold text-neutral-900 dark:text-white">{t("passwordReset.title")}</h1>
                {isInvalid ? (
                    <>
                        <p role="alert" className="text-sm text-muted-foreground">{t("passwordReset.invalid")}</p>
                        <Button asChild variant="outline" className="w-full"><Link to="/signin">{t("actions.signin")}</Link></Button>
                    </>
                ) : (
                    <form onSubmit={handleSubmit} className="space-y-5">
                        <div className="space-y-2">
                            <Label htmlFor="new-password">{t("pages.preferences.newPassword")}</Label>
                            <Input
                                id="new-password"
                                type="password"
                                autoComplete="new-password"
                                autoFocus
                                required
                                minLength={6}
                                aria-describedby="new-password-hint"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                            />
                            <p id="new-password-hint" className="text-xs text-muted-foreground">{t("passwordReset.minLength")}</p>
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="confirm-password">{t("pages.preferences.confirmNewPassword")}</Label>
                            <Input
                                id="confirm-password"
                                type="password"
                                autoComplete="new-password"
                                required
                                value={confirmation}
                                onChange={(e) => setConfirmation(e.target.value)}
                            />
                        </div>
                        <Button type="submit" size="lg" className="w-full" disabled={resetMutation.isPending}>
                            {resetMutation.isPending && <Loader2 className="!w-4 !h-4 animate-spin" />}
                            {t("actions.save")}
                        </Button>
                    </form>
                )}
            </div>
        </main>
    )
}

/** Where a password reset link leads; its token is after the #. */
const ResetPasswordPage = () => {
    const token = useLocation().hash.slice(1)
    // Opening a newer link in the same tab only changes the hash; start over.
    return <ResetPasswordForm key={token} token={token} />
}

export default ResetPasswordPage
