import { useQuery, useQueryClient } from "@tanstack/react-query"
import { useLocation, useParams } from "react-router-dom"
import useCurrentWorkspaceId from "@/hooks/use-currentworkspace-id"
import { useEffect, useRef, useState } from "react"
import { MessageCircle } from "lucide-react"
import { useTranslation } from "react-i18next"
import { isAxiosError } from "axios"
import { getNote, NoteData } from "@/api/note"
import useDocumentTitle from "@/hooks/use-document-title"
import useDelayedFlag from "@/hooks/use-delayed-flag"
import LoadError from "@/components/loaderror/LoadError"
import NoteDetailView from "@/components/notedetail/NoteDetailView"
import { useNoteCollab } from "@/hooks/use-note-collab"
import { discardBlankNote } from "@/lib/discard-blank-note"
import NoteDetailMenu from "@/components/notedetailmenu/NoteDetailMenu"
import OfflineIndicator from "@/components/notedetail/OfflineIndicator"
import CommentSidebar from "@/components/commentsidebar/CommentSidebar"
import VersionHistorySidebar from "@/components/noteversions/VersionHistorySidebar"

const NoteDetailPage = () => {
    const { t } = useTranslation()
    const [note, setNote] = useState<NoteData | null>(null)
    // At most one side panel is open: comments or version history.
    const [panel, setPanel] = useState<'comments' | 'history' | null>(null)
    const showComments = panel === 'comments'
    const showHistory = panel === 'history'
    const togglePanel = (p: 'comments' | 'history') => setPanel(prev => prev === p ? null : p)
    const currentWorkspaceId = useCurrentWorkspaceId()
    const { noteId } = useParams()
    // A note card's menu links here with the version history open.
    const opensHistory = useLocation().state?.panel === 'history'
    const queryClient = useQueryClient()

    // Connect to Hocuspocus for real-time collaboration
    const {
        isReady,
        isConnected,
        title: wsTitle,
        sendUpdateTitle,
        room
    } = useNoteCollab({
        noteId: noteId || '',
        workspaceId: currentWorkspaceId || '',
        enabled: !!noteId && !!currentWorkspaceId,
        onLeaveBlank: (workspaceId, id) => { void discardBlankNote(queryClient, workspaceId, id) },
    })

    // Always fetch note metadata from REST API
    // gcTime: 0 ensures stale content is not shown when navigating back to a note,
    // since content is the source of truth in Y.js (not the REST API snapshot).
    const { data: fetchedNote, error, refetch } = useQuery({
        queryKey: ['note', currentWorkspaceId, noteId],
        queryFn: () => getNote(currentWorkspaceId, noteId!),
        enabled: !!noteId && !!currentWorkspaceId,
        gcTime: 0,
    })
    useDocumentTitle(note ? (isReady ? wsTitle : note.title) || t("notes.untitled") : undefined)

    // Brief drops reconnect on their own, so don't flash the icon for them.
    const isOffline = useDelayedFlag(isReady && !isConnected, 2000)
    const cannotConnect = useDelayedFlag(!!note && !isReady && !isConnected, 8000)

    // Reset note when navigating to a different note to avoid showing stale content
    useEffect(() => {
        setNote(null)
        setPanel(prev => opensHistory ? 'history' : prev === 'history' ? null : prev)
    }, [noteId, opensHistory])

    useEffect(() => {
        if (fetchedNote) {
            setNote(fetchedNote)
        }
    }, [fetchedNote])

    // Track current noteId in a ref so the wsTitle sync effect can read it
    // without taking noteId as a dependency (prevents stale-title cross-note pollution)
    const noteIdRef = useRef(noteId ?? '')
    useEffect(() => {
        noteIdRef.current = noteId ?? ''
    }, [noteId])

    // Sync WebSocket title changes back into React Query cache.
    // noteId is intentionally read from a ref (not a dep) so this effect only fires
    // when wsTitle itself changes — not when noteId changes. Without this, navigating
    // away from a titled note would momentarily write the old title into the new note's
    // cache entry before the WS cleanup resets wsTitle to ''.
    useEffect(() => {
        if (!isReady || !currentWorkspaceId) return
        const currentNoteId = noteIdRef.current
        if (!currentNoteId) return

        queryClient.setQueryData(['note', currentWorkspaceId, currentNoteId], (old: NoteData | undefined) => {
            if (!old) return old
            return { ...old, title: wsTitle }
        })

        queryClient.setQueriesData(
            { queryKey: ['notes', currentWorkspaceId], exact: false },
            (old: any) => {
                if (!old?.pages) return old
                return {
                    ...old,
                    pages: old.pages.map((page: NoteData[]) =>
                        page.map((n: NoteData) => n.id === currentNoteId ? { ...n, title: wsTitle } : n)
                    )
                }
            }
        )
    }, [wsTitle, currentWorkspaceId, queryClient])

    if ((error && !note) || cannotConnect) {
        // The API answers 400 for a note that doesn't exist.
        const status = isAxiosError(error) ? error.response?.status : undefined
        const unavailable = !!error && !note && (status === 400 || status === 403 || status === 404)
        return (
            <div className="flex items-center justify-center h-full bg-white dark:bg-[#191919]">
                {unavailable
                    ? <LoadError message={t("messages.noteUnavailable")} />
                    : <LoadError onRetry={() => cannotConnect ? window.location.reload() : refetch()} />}
            </div>
        )
    }

    return (
        <div className="flex bg-white dark:bg-[#191919] xl:w-full h-full min-w-0">
            <NoteDetailView
                note={note}
                menu={note ? (
                    <div className="flex items-center gap-1">
                        <OfflineIndicator offline={isOffline} />
                        <button
                            className={`p-2 rounded ${showComments ? 'text-primary' : 'text-muted-foreground'} hover:bg-gray-100 dark:hover:bg-neutral-800`}
                            onClick={() => togglePanel('comments')}
                            title={t("comments.title")}
                            aria-label={t("comments.title")}
                            aria-pressed={showComments}
                        >
                            <MessageCircle size={16} />
                        </button>
                        <NoteDetailMenu note={note} onShowHistory={() => setPanel('history')} />
                    </div>
                ) : undefined}
                wsTitle={wsTitle}
                wsReady={isReady}
                onTitleChange={sendUpdateTitle}
                room={room}
            />
            {currentWorkspaceId && noteId && (
                <CommentSidebar
                    workspaceId={currentWorkspaceId}
                    noteId={noteId}
                    open={showComments}
                    onOpenChange={(o) => setPanel(o ? 'comments' : null)}
                />
            )}
            {currentWorkspaceId && noteId && (
                <VersionHistorySidebar
                    workspaceId={currentWorkspaceId}
                    noteId={noteId}
                    open={showHistory}
                    onOpenChange={(o) => setPanel(o ? 'history' : null)}
                    room={room}
                    currentUpdatedAt={note?.updated_at}
                    currentUpdatedBy={note?.updated_by}
                />
            )}
        </div>
    )
}

export default NoteDetailPage
