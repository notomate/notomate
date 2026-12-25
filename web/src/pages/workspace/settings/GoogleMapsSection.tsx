import { useEffect, useState } from "react"
import { useTranslation } from "react-i18next"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { Loader, Trash2 } from "lucide-react"
import { deleteGoogleMapsIntegration, googleMapsErrorMessage, updateGoogleMapsIntegration } from "@/api/googleMaps"
import { googleMapsStatusKey, useGoogleMapsStatus } from "@/hooks/use-google-maps"
import SettingsCard from "@/components/settings/SettingsCard"
import StatusBadge from "@/components/settings/StatusBadge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { toast } from "@/stores/toast"

// Workspace-level Google Maps key. Keys are write-only: the API reports
// whether they are set but never returns them.
const GoogleMapsSection = ({ workspaceId }: { workspaceId: string }) => {
    const { t } = useTranslation()
    const queryClient = useQueryClient()
    const { data: status } = useGoogleMapsStatus(workspaceId)
    const [serverKey, setServerKey] = useState("")
    const [browserKey, setBrowserKey] = useState("")
    const [mapId, setMapId] = useState("")

    useEffect(() => {
        setMapId(status?.map_id ?? "")
    }, [status?.map_id])

    const invalidate = () => {
        queryClient.invalidateQueries({ queryKey: googleMapsStatusKey(workspaceId) })
        queryClient.invalidateQueries({ queryKey: ['googleMapsBrowserKey', workspaceId] })
    }

    const saveMutation = useMutation({
        mutationFn: (clearBrowserKey: boolean) => updateGoogleMapsIntegration(workspaceId, {
            server_key: serverKey,
            browser_key: browserKey,
            clear_browser_key: clearBrowserKey,
            map_id: mapId,
        }),
        onSuccess: () => {
            toast.success(t("googleMaps.settings.saved"))
            setServerKey("")
            setBrowserKey("")
            invalidate()
        },
        onError: error => toast.error(googleMapsErrorMessage(error, t)),
    })

    const deleteMutation = useMutation({
        mutationFn: () => deleteGoogleMapsIntegration(workspaceId),
        onSuccess: () => {
            toast.success(t("googleMaps.settings.removed"))
            invalidate()
        },
        onError: error => toast.error(googleMapsErrorMessage(error, t)),
    })

    const configured = !!status?.configured

    return (
        <SettingsCard
            title={t("googleMaps.settings.title")}
            description={t("googleMaps.settings.hint")}
            action={
                <StatusBadge tone={configured ? "success" : "neutral"}>
                    {configured ? t("googleMaps.settings.configured") : t("googleMaps.settings.notConfigured")}
                </StatusBadge>
            }
        >

            <label className="flex flex-col gap-1.5 text-sm font-medium">
                <span>{t("googleMaps.settings.serverKey")}</span>
                <Input
                    type="password"
                    autoComplete="off"
                    placeholder={configured ? t("googleMaps.settings.keepExisting") : "AIza..."}
                    value={serverKey}
                    onChange={e => setServerKey(e.target.value)}
                />
                <span className="text-xs font-normal text-muted-foreground">{t("googleMaps.settings.serverKeyHint")}</span>
            </label>

            <label className="flex flex-col gap-1.5 text-sm font-medium">
                <span className="flex items-center gap-2">
                    {t("googleMaps.settings.browserKey")}
                    {status?.has_browser_key && (
                        <button
                            type="button"
                            className="text-xs text-red-500 dark:text-red-400 hover:underline"
                            onClick={() => saveMutation.mutate(true)}
                        >
                            {t("googleMaps.settings.clearBrowserKey")}
                        </button>
                    )}
                </span>
                <Input
                    type="password"
                    autoComplete="off"
                    placeholder={status?.has_browser_key ? t("googleMaps.settings.keepExisting") : t("googleMaps.settings.optional")}
                    value={browserKey}
                    onChange={e => setBrowserKey(e.target.value)}
                />
                <span className="text-xs font-normal text-muted-foreground">{t("googleMaps.settings.browserKeyHint")}</span>
            </label>

            <label className="flex flex-col gap-1.5 text-sm font-medium">
                <span>{t("googleMaps.settings.mapId")}</span>
                <Input
                    placeholder={t("googleMaps.settings.optional")}
                    value={mapId}
                    onChange={e => setMapId(e.target.value)}
                />
            </label>

            <div className="flex items-center gap-2 justify-end">
                {configured && (
                    <Button
                        variant="ghost"
                        className="text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20"
                        onClick={() => { if (confirm(t("googleMaps.settings.removeConfirm"))) deleteMutation.mutate() }}
                        disabled={deleteMutation.isPending}
                    >
                        <Trash2 size={16} />{t("actions.delete")}
                    </Button>
                )}
                <Button
                    onClick={() => saveMutation.mutate(false)}
                    disabled={saveMutation.isPending || (!configured && !serverKey.trim())}
                >
                    {saveMutation.isPending ? <Loader size={16} className="animate-spin" /> : t("googleMaps.settings.save")}
                </Button>
            </div>
        </SettingsCard>
    )
}

export default GoogleMapsSection
