import { Archive } from "lucide-react"
import { useTranslation } from "react-i18next"
import { NoteData } from "@/api/note"
import useArchiveNote from "@/hooks/use-archive-note"
import { useCurrentUserStore } from "@/stores/current-user"

/** Says that the open note is archived and lets its creator restore it. */
const ArchivedBanner = ({ note, workspaceId }: { note: NoteData; workspaceId: string }) => {
    const { t } = useTranslation()
    const { user } = useCurrentUserStore()
    const archiveMutation = useArchiveNote(workspaceId, note)
    return (
        <div role="status" className="shrink-0 mx-2 lg:mx-4 mb-2 flex items-center gap-2 rounded-lg px-3 py-2 text-sm bg-neutral-100 dark:bg-neutral-800 text-gray-700 dark:text-gray-200">
            <Archive size={16} className="shrink-0 text-muted-foreground" />
            <span className="flex-1 min-w-0">{t("notes.archivedBanner")}</span>
            {!!user?.id && user.id === note.created_by_id && (
                <button
                    type="button"
                    disabled={archiveMutation.isPending}
                    onClick={() => archiveMutation.mutate(false)}
                    className="shrink-0 rounded-md px-2 py-1 font-medium text-primary hover:bg-neutral-200 dark:hover:bg-neutral-700 disabled:opacity-50"
                >
                    {t("actions.unarchive")}
                </button>
            )}
        </div>
    )
}

export default ArchivedBanner
