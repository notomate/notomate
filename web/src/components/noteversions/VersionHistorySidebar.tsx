import { FC, useRef, useState } from "react"
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { History, RotateCcw, X } from "lucide-react"
import { getNoteVersion, listNoteVersions, NoteVersionData, restoreNoteVersion } from "@/api/noteVersion"
import type { NoteRoom } from "@/hooks/use-note-collab"
import { useToastStore } from "@/stores/toast"
import Avatar from "@/components/avatar/Avatar"
import { Modal } from "@/components/ui/modal"
import { Button } from "@/components/ui/button"
import Renderer from "@/components/renderer/Renderer"
import useMobileSheet from "@/hooks/use-mobile-sheet"
import { writeVersionToRoom } from "./restore"

const PAGE_SIZE = 50

interface VersionHistorySidebarProps {
  workspaceId: string
  noteId: string
  open: boolean
  onOpenChange: (open: boolean) => void
  /** The live collab room; restoring writes into it. */
  room: NoteRoom | null
  /** The note as it is now, shown as the first entry. */
  currentUpdatedAt?: string
  currentUpdatedBy?: string
}

const VersionHistorySidebar: FC<VersionHistorySidebarProps> = ({
  workspaceId, noteId, open, onOpenChange, room, currentUpdatedAt, currentUpdatedBy,
}) => {
  const { t, i18n } = useTranslation()
  const { addToast } = useToastStore()
  const queryClient = useQueryClient()
  const [previewId, setPreviewId] = useState<string | null>(null)

  const bodyRef = useRef<HTMLDivElement>(null)
  const { isHidden, isDragging, dragStyle, dragHandleProps } = useMobileSheet({
    open,
    onClose: () => onOpenChange(false),
    scrollRef: bodyRef,
  })

  const listKey = ["note-versions", workspaceId, noteId]
  const versions = useInfiniteQuery({
    queryKey: listKey,
    queryFn: ({ pageParam }) => listNoteVersions(workspaceId, noteId, pageParam, PAGE_SIZE),
    initialPageParam: "",
    getNextPageParam: (last) => last.length === PAGE_SIZE ? last[last.length - 1].created_at : undefined,
    enabled: open && !!workspaceId && !!noteId,
    // History grows while the note is edited; refetch each time the panel opens.
    staleTime: 0,
  })
  const items = versions.data?.pages.flat() ?? []

  const preview = useQuery({
    queryKey: ["note-version", workspaceId, noteId, previewId],
    queryFn: () => getNoteVersion(workspaceId, noteId, previewId!),
    enabled: !!previewId,
  })

  const restore = useMutation({
    mutationFn: (versionId: string) => restoreNoteVersion(workspaceId, noteId, versionId),
    onSuccess: (v) => {
      if (!room) return
      writeVersionToRoom(room, v.title, v.content ?? "")
      addToast({ title: t("versions.restored"), type: "success" })
      setPreviewId(null)
      queryClient.invalidateQueries({ queryKey: listKey })
    },
    onError: () => addToast({ title: t("versions.restoreFailed"), type: "error" }),
  })

  const formatTime = (s?: string) => {
    const d = new Date(s ?? "")
    if (isNaN(d.getTime())) return ""
    return d.toLocaleString(i18n.language, { dateStyle: "medium", timeStyle: "short" })
  }

  const handleRestore = (v: NoteVersionData) => {
    if (!room) {
      addToast({ title: t("versions.restoreFailed"), type: "error" })
      return
    }
    if (confirm(t("versions.restoreConfirm", { time: formatTime(v.edited_at || v.created_at) }))) {
      restore.mutate(v.id)
    }
  }

  if (!open && isHidden) {
    return null
  }

  const previewItem = items.find(v => v.id === previewId)

  return (
    <>
      {open && (
        <div className="fixed inset-0 bg-black/50 dark:bg-black/70 z-drawer-backdrop lg:hidden" onClick={() => onOpenChange(false)} />
      )}
      <aside
        className={`fixed bottom-0 left-0 right-0 z-drawer max-h-[calc(100dvh-var(--mobile-topbar-height))] rounded-t-2xl dark:max-lg:ring-1 dark:max-lg:ring-white/10
        ${open ? "translate-y-0" : "translate-y-full lg:translate-y-0"}
        ${open ? "" : "lg:hidden"}
        ${isDragging ? "" : "transition-transform duration-300 ease-out"}
        lg:static lg:translate-y-0 lg:max-h-none lg:rounded-none lg:h-full lg:w-80 lg:shrink-0
        flex flex-col border-l dark:border-neutral-700 bg-white dark:bg-neutral-900 overflow-hidden`}
        style={dragStyle}
      >
        <div
          className="shrink-0 flex items-center justify-center py-2 cursor-grab active:cursor-grabbing lg:hidden touch-none"
          {...dragHandleProps}
        >
          <div className="w-10 h-1 bg-gray-300 dark:bg-gray-600 rounded-full" />
        </div>

        <div className="flex items-center justify-between px-4 py-3 border-b dark:border-neutral-700 shrink-0">
          <h2 className="text-sm font-medium text-gray-700 dark:text-gray-200">{t("versions.title")}</h2>
          <button className="hidden lg:block p-1 text-muted-foreground hover:text-gray-700 dark:hover:text-gray-200" onClick={() => onOpenChange(false)}>
            <X size={16} />
          </button>
        </div>

        <div ref={bodyRef} className="flex-1 overflow-y-auto">
          <div className="px-4 py-3 border-b dark:border-neutral-700 bg-gray-50 dark:bg-neutral-800/50">
            <div className="text-sm font-medium text-gray-700 dark:text-gray-200">{t("versions.current")}</div>
            <div className="text-xs text-muted-foreground mt-0.5">
              {formatTime(currentUpdatedAt)}{currentUpdatedBy ? ` · ${currentUpdatedBy}` : ""}
            </div>
          </div>

          {versions.isError && (
            <p className="px-4 py-6 text-sm text-muted-foreground text-center">{t("versions.loadFailed")}</p>
          )}
          {versions.isSuccess && items.length === 0 && (
            <div className="px-4 py-8 flex flex-col items-center gap-2 text-center text-muted-foreground">
              <History size={20} />
              <p className="text-sm">{t("versions.empty")}</p>
            </div>
          )}

          {items.map(v => (
            <button
              key={v.id}
              type="button"
              className={`w-full text-left px-4 py-3 border-b dark:border-neutral-700 flex gap-3 items-start hover:bg-gray-50 dark:hover:bg-neutral-800 ${previewId === v.id ? "bg-primary-lighter dark:bg-primary-light/20" : ""}`}
              onClick={() => setPreviewId(v.id)}
            >
              <Avatar name={v.created_by} avatarUrl={v.created_by_avatar_url} size={24} />
              <div className="min-w-0 flex-1">
                <div className="text-sm text-gray-700 dark:text-gray-200">{formatTime(v.edited_at || v.created_at)}</div>
                <div className="text-xs text-muted-foreground truncate">
                  {v.created_by}{v.title ? ` · ${v.title}` : ""}
                </div>
              </div>
            </button>
          ))}

          {versions.hasNextPage && (
            <button
              type="button"
              className="w-full px-4 py-3 text-xs text-muted-foreground hover:text-gray-700 dark:hover:text-gray-300 disabled:opacity-50"
              disabled={versions.isFetchingNextPage}
              onClick={() => versions.fetchNextPage()}
            >
              {t("versions.loadMore")}
            </button>
          )}
        </div>
      </aside>

      <Modal
        open={!!previewId}
        onOpenChange={(o) => { if (!o) setPreviewId(null) }}
        title={previewItem ? formatTime(previewItem.edited_at || previewItem.created_at) : t("versions.preview")}
        showClose
        className="max-w-[860px] w-[95vw] max-h-[90vh] flex flex-col"
      >
        <div className="flex-1 min-h-0 overflow-y-auto border rounded-lg dark:border-neutral-700 px-6 py-4">
          {preview.isLoading && <p className="text-sm text-muted-foreground">{t("versions.loading")}</p>}
          {preview.isError && <p className="text-sm text-muted-foreground">{t("versions.loadFailed")}</p>}
          {preview.data && (
            <>
              <h1 className="text-2xl font-bold mb-4 break-words">{preview.data.title || t("versions.untitled")}</h1>
              <Renderer content={preview.data.content ?? ""} workspaceId={workspaceId} />
            </>
          )}
        </div>
        <div className="flex justify-end gap-2 mt-4 shrink-0">
          <Button variant="ghost" size="sm" onClick={() => setPreviewId(null)}>
            {t("actions.cancel")}
          </Button>
          <Button
            size="sm"
            disabled={!preview.data || restore.isPending}
            onClick={() => preview.data && handleRestore(preview.data)}
          >
            <RotateCcw size={14} />
            {t("versions.restore")}
          </Button>
        </div>
      </Modal>
    </>
  )
}

export default VersionHistorySidebar
