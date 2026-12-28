import { useTranslation } from "react-i18next"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { ArchiveRestore, Trash2 } from "lucide-react"
import { deleteTrashedNote, emptyTrash, getTrash, restoreTrashedNote, TrashedNote } from "@/api/note"
import { Button } from "@/components/ui/button"
import LoadError from "@/components/loaderror/LoadError"
import OneColumn from "@/components/onecolumn/OneColumn"
import useCurrentWorkspaceId from "@/hooks/use-currentworkspace-id"
import useDocumentTitle from "@/hooks/use-document-title"
import { formatApiDate } from "@/lib/format-date"
import { invalidateNoteLists } from "@/lib/note-lists"
import { noteExcerpt } from "@/lib/note-excerpt"
import { toast } from "@/stores/toast"

/** The notes the user deleted in this workspace, to restore or delete for good. */
const TrashPage = () => {
    const { t, i18n } = useTranslation()
    const workspaceId = useCurrentWorkspaceId()
    const queryClient = useQueryClient()

    useDocumentTitle(t("menu.trash"))

    const { data: notes = [], isLoading, isError, refetch } = useQuery({
        queryKey: ["trash", workspaceId],
        queryFn: () => getTrash(workspaceId),
        enabled: !!workspaceId,
        staleTime: 0,
    })

    const restoreMutation = useMutation({
        mutationFn: (id: string) => restoreTrashedNote(workspaceId, id),
        onSuccess: async () => {
            toast.success(t("trash.restored"))
            await invalidateNoteLists(queryClient)
        },
        onError: () => toast.error(t("trash.restoreFailed")),
    })
    const deleteMutation = useMutation({
        mutationFn: (id: string) => deleteTrashedNote(workspaceId, id),
        onError: () => toast.error(t("messages.deleteNoteFailed")),
        onSettled: () => queryClient.invalidateQueries({ queryKey: ["trash", workspaceId] }),
    })
    const emptyMutation = useMutation({
        mutationFn: () => emptyTrash(workspaceId),
        onError: () => toast.error(t("messages.deleteNoteFailed")),
        onSettled: () => queryClient.invalidateQueries({ queryKey: ["trash", workspaceId] }),
    })
    const busy = restoreMutation.isPending || deleteMutation.isPending || emptyMutation.isPending

    const titleOf = (note: TrashedNote) => note.title || t("notes.untitled")

    const handleDelete = (note: TrashedNote) => {
        if (window.confirm(t("trash.deleteForeverConfirm", { title: titleOf(note) }))) {
            deleteMutation.mutate(note.id)
        }
    }
    const handleEmpty = () => {
        if (window.confirm(t("trash.emptyTrashConfirm"))) emptyMutation.mutate()
    }

    return <OneColumn>
        <div className="w-full px-4 xl:px-4">
            <div className="flex flex-col min-h-screen pb-6 max-w-3xl">
                <div className="py-2.5 flex items-center justify-between gap-2">
                    <h1 className="sm:text-xl font-semibold h-10 flex items-center min-w-0">
                        <span className="truncate">{t("menu.trash")}</span>
                    </h1>
                    {notes.length > 0 && (
                        <Button variant="outline" size="sm" onClick={handleEmpty} disabled={busy}>{t("trash.emptyTrash")}</Button>
                    )}
                </div>
                <p className="pb-3 text-sm text-muted-foreground">{t("trash.hint")}</p>

                <div className="w-full overflow-hidden rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800">
                    {isLoading ? (
                        <div className="h-16 animate-pulse bg-neutral-50 dark:bg-neutral-700/40" />
                    ) : isError ? (
                        <LoadError onRetry={() => refetch()} />
                    ) : notes.length === 0 ? (
                        <div className="p-8 text-center text-sm text-icon">{t("trash.empty")}</div>
                    ) : (
                        <ul className="divide-y divide-neutral-100 dark:divide-neutral-700">
                            {notes.map((note) => {
                                const excerpt = noteExcerpt(note.content)
                                return (
                                    <li key={note.id} className="flex items-start gap-2 px-4 py-3">
                                        <div className="flex-1 min-w-0">
                                            <div className="truncate font-medium text-foreground">{titleOf(note)}</div>
                                            {excerpt && <div className="mt-0.5 line-clamp-2 text-sm text-muted-foreground">{excerpt}</div>}
                                            <div className="mt-1 flex flex-wrap gap-x-1.5 text-xs text-icon">
                                                <span>{t("trash.deletedOn", { date: formatApiDate(note.deleted_at, i18n.language) })}</span>
                                                {note.purge_at && <span aria-hidden>·</span>}
                                                {note.purge_at && <span>{t("trash.purgedOn", { date: formatApiDate(note.purge_at, i18n.language) })}</span>}
                                            </div>
                                        </div>
                                        <Button variant="outline" size="sm" className="shrink-0" onClick={() => restoreMutation.mutate(note.id)} disabled={busy}>
                                            <ArchiveRestore size={15} />
                                            {t("trash.restore")}
                                        </Button>
                                        <button
                                            type="button"
                                            onClick={() => handleDelete(note)}
                                            disabled={busy}
                                            title={t("trash.deleteForever")}
                                            aria-label={t("trash.deleteForever")}
                                            className="shrink-0 p-2 rounded-md text-icon hover:bg-icon-hover hover:text-red-500 disabled:opacity-50"
                                        >
                                            <Trash2 size={16} />
                                        </button>
                                    </li>
                                )
                            })}
                        </ul>
                    )}
                </div>
            </div>
        </div>
    </OneColumn>
}

export default TrashPage
