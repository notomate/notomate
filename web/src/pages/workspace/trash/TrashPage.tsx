import { useTranslation } from "react-i18next"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { ArchiveRestore, Trash2 } from "lucide-react"
import { deleteTrashedNote, emptyTrash, getTrash, restoreTrashedNote, TrashedNote } from "@/api/note"
import LoadError from "@/components/loaderror/LoadError"
import NoteCard from "@/components/notecard/NoteCard"
import NoteCardSkeleton from "@/components/notecard/NoteCardSkeleton"
import SectionPage from "@/components/sectionpage/SectionPage"
import HeaderAction from "@/components/sectionpage/HeaderAction"
import useCurrentWorkspaceId from "@/hooks/use-currentworkspace-id"
import useDocumentTitle from "@/hooks/use-document-title"
import { formatApiDate } from "@/lib/format-date"
import { invalidateNoteLists } from "@/lib/note-lists"
import { toast } from "@/stores/toast"

const actionClass = "p-1 text-muted-foreground hover:bg-neutral-100 dark:hover:bg-neutral-700 rounded-md disabled:opacity-50"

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

    return <SectionPage
        title={t("menu.trash")}
        actions={notes.length > 0 && <HeaderAction icon={Trash2} label={t("trash.emptyTrash")} onClick={handleEmpty} disabled={busy} danger />}
    >
        <div className="max-w-3xl">
            <p className="pb-3 text-sm text-muted-foreground">{t("trash.hint")}</p>

            {isLoading ? (
                <NoteCardSkeleton />
            ) : isError ? (
                <LoadError onRetry={() => refetch()} />
            ) : notes.length === 0 ? (
                <div className="py-16 text-center text-sm text-muted-foreground">{t("trash.empty")}</div>
            ) : (
                <div className="flex flex-col gap-2">
                    {notes.map((note) => (
                        <NoteCard
                            key={note.id}
                            note={note}
                            workspaceId={workspaceId}
                            showLink={false}
                            showComments={false}
                            showPinned
                            actions={<>
                                <button
                                    type="button"
                                    onClick={() => restoreMutation.mutate(note.id)}
                                    disabled={busy}
                                    title={t("trash.restore")}
                                    aria-label={t("trash.restore")}
                                    className={actionClass}
                                >
                                    <ArchiveRestore size={16} />
                                </button>
                                <button
                                    type="button"
                                    onClick={() => handleDelete(note)}
                                    disabled={busy}
                                    title={t("trash.deleteForever")}
                                    aria-label={t("trash.deleteForever")}
                                    className={`${actionClass} hover:text-red-500`}
                                >
                                    <Trash2 size={16} />
                                </button>
                            </>}
                            footer={
                                <div className="flex flex-wrap gap-x-1.5 text-xs text-muted-foreground">
                                    <span>{t("trash.deletedOn", { date: formatApiDate(note.deleted_at, i18n.language) })}</span>
                                    {note.purge_at && <span aria-hidden>·</span>}
                                    {note.purge_at && <span>{t("trash.purgedOn", { date: formatApiDate(note.purge_at, i18n.language) })}</span>}
                                </div>
                            }
                        />
                    ))}
                </div>
            )}
        </div>
    </SectionPage>
}

export default TrashPage
