import { useRef, useState } from "react"
import { useTranslation } from "react-i18next"
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import { Plus, Loader, Upload, FileCode } from "lucide-react"
import useCurrentWorkspaceId from "@/hooks/use-currentworkspace-id"
import { listWorkflowFiles, uploadWorkflowFile, deleteWorkflowFile, WorkflowFileData } from "@/api/workflowFile"
import DeleteIconButton from "@/components/settings/DeleteIconButton"
import SettingsCard from "@/components/settings/SettingsCard"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { requestErrorMessage } from "@/lib/request-error"
import { toast } from "@/stores/toast"

const formatFileSize = (bytes: number) => {
    if (bytes === 0) return '0 Bytes'
    const k = 1024
    const sizes = ['Bytes', 'KB', 'MB', 'GB']
    const i = Math.floor(Math.log(bytes) / Math.log(k))
    return Math.round(bytes / Math.pow(k, i) * 100) / 100 + ' ' + sizes[i]
}

// Upload form: a file picker plus an editable relative path (prefilled from
// the picked file's name), styled to match AddEntryForm in
// WorkflowVarsSecretsSection so vars/secrets/files read as one system.
const AddFileForm = ({
    isPending, onSubmit, onCancel,
}: {
    isPending: boolean
    onSubmit: (file: File, path: string) => void
    onCancel: () => void
}) => {
    const { t } = useTranslation()
    const fileInputRef = useRef<HTMLInputElement>(null)
    const [file, setFile] = useState<File | null>(null)
    const [path, setPath] = useState("")

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const picked = e.target.files?.[0] ?? null
        setFile(picked)
        if (picked && !path) setPath(picked.name)
    }

    return (
        <form
            onSubmit={e => { e.preventDefault(); if (file && path) onSubmit(file, path) }}
            className="flex flex-col gap-2 p-3 bg-neutral-100 dark:bg-neutral-900 rounded-xl"
        >
            <div className="flex gap-2 flex-wrap">
                <Button
                    type="button"
                    variant="outline"
                    className="shrink-0 bg-white dark:bg-neutral-800"
                    onClick={() => fileInputRef.current?.click()}
                >
                    <Upload size={14} />
                    <span className="truncate max-w-[160px]">{file ? file.name : t("pages.settings.chooseFile")}</span>
                </Button>
                <input ref={fileInputRef} type="file" className="hidden" onChange={handleFileChange} />
                <Input
                    className="flex-1 basis-36 w-auto min-w-0 font-mono"
                    placeholder={t("pages.settings.filePathPlaceholder")}
                    value={path}
                    onChange={e => setPath(e.target.value)}
                />
            </div>
            <div className="flex gap-2 justify-end">
                <Button type="button" variant="ghost" onClick={onCancel}>
                    {t("actions.cancel")}
                </Button>
                <Button type="submit" disabled={isPending || !file || !path}>
                    {isPending && <Loader size={14} className="animate-spin" />}
                    {t("actions.add")}
                </Button>
            </div>
        </form>
    )
}

// Codebase files shared by every workflow in the workspace (same scope as
// WorkflowVarsSecretsSection), rendered alongside it in workspace settings.
const WorkflowFilesSection = () => {
    const { t } = useTranslation()
    const currentWorkspaceId = useCurrentWorkspaceId()
    const queryClient = useQueryClient()
    const [showAddFile, setShowAddFile] = useState(false)

    const filesQueryKey = ['workflowFiles', currentWorkspaceId]

    const { data: files = [] } = useQuery({
        queryKey: filesQueryKey,
        queryFn: () => listWorkflowFiles(currentWorkspaceId),
        enabled: !!currentWorkspaceId,
    })

    const handleError = (error: unknown) => {
        toast.error(requestErrorMessage(error, t("messages.settingsUpdateFailed")))
    }

    const uploadMutation = useMutation({
        mutationFn: ({ file, path }: { file: File; path: string }) => uploadWorkflowFile(currentWorkspaceId, file, path),
        onSuccess: () => {
            setShowAddFile(false)
            toast.success(t("pages.settings.fileUploaded"))
            queryClient.invalidateQueries({ queryKey: filesQueryKey })
        },
        onError: handleError,
    })

    const deleteMutation = useMutation({
        mutationFn: (fileId: string) => deleteWorkflowFile(currentWorkspaceId, fileId),
        onSuccess: () => {
            toast.success(t("pages.settings.fileDeleted"))
            queryClient.invalidateQueries({ queryKey: filesQueryKey })
        },
        onError: handleError,
    })

    return (
        <SettingsCard
            title={t("pages.settings.workflowFiles")}
            description={t("pages.settings.workflowFilesHint")}
            action={!showAddFile && (
                <Button variant="outline" onClick={() => setShowAddFile(true)}>
                    <Plus size={16} />
                    {t("pages.settings.addFile")}
                </Button>
            )}
        >
            {showAddFile && (
                <AddFileForm
                    isPending={uploadMutation.isPending}
                    onSubmit={(file, path) => uploadMutation.mutate({ file, path })}
                    onCancel={() => setShowAddFile(false)}
                />
            )}

            {files.length === 0 ? (
                <div className="text-sm text-muted-foreground">
                    {t("pages.settings.noFiles")}
                </div>
            ) : (
                <div className="flex flex-col divide-y divide-neutral-200 dark:divide-neutral-700">
                    {files.map((f: WorkflowFileData) => (
                        <div key={f.id} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
                            <FileCode size={16} className="shrink-0 opacity-50" />
                            <div className="flex-1 min-w-0">
                                <div className="font-medium font-mono truncate">{f.path}</div>
                                <div className="text-xs text-muted-foreground truncate">
                                    {formatFileSize(f.size)}
                                </div>
                            </div>
                            <DeleteIconButton
                                label={t("actions.delete")}
                                disabled={deleteMutation.isPending}
                                onClick={() => {
                                    if (confirm(`${f.path}\n\n${t("pages.settings.deleteFileConfirm")}`)) deleteMutation.mutate(f.id)
                                }}
                            />
                        </div>
                    ))}
                </div>
            )}
        </SettingsCard>
    )
}

export default WorkflowFilesSection
