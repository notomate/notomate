import { FC, useRef, useState, useEffect } from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { deleteNote, NoteData, updateNotePinned, updateNoteVisibility } from "@/api/note"
import { useTranslation } from "react-i18next"
import { Archive, ArchiveRestore, Trash2, Ellipsis, Globe2, Lock, Building, Pin, PinOff, History } from "lucide-react"
import { useNavigate } from "react-router-dom"
import useArchiveNote from "@/hooks/use-archive-note"
import { useToastStore } from "@/stores/toast"
import { useCurrentUserStore } from "@/stores/current-user"
import { Visibility } from "@/types/visibility"
import { invalidateNoteLists } from "@/lib/note-lists"
import { BottomSheet } from "@/components/ui/bottom-sheet"
import { menuIconClass, menuItemClass, menuListClass, menuSurfaceClass } from "@/components/ui/menu"
import { useIsLg } from "@/hooks/use-media-query"

interface NoteCardMenuProps {
    note: NoteData
    workspaceId: string
}

const NoteCardMenu: FC<NoteCardMenuProps> = ({ note, workspaceId }) => {
    const { t } = useTranslation()
    const { addToast } = useToastStore()
    const queryClient = useQueryClient()
    const navigate = useNavigate()
    const { user } = useCurrentUserStore()
    const isCreator = !!user?.id && user.id === note.created_by_id
    const [isMenuOpened, setIsMenuOpened] = useState(false)
    const menuRef = useRef<HTMLDivElement>(null)
    const buttonRef = useRef<HTMLButtonElement>(null)
    const isLg = useIsLg()

    const deleteNoteMutation = useMutation({
        mutationFn: () => {
            if (!note.id) throw new Error('Missing required parameters')
            return deleteNote(workspaceId, note.id)
        },
        onSuccess: async () => {
            try {
                await invalidateNoteLists(queryClient)
                setIsMenuOpened(false)
                addToast({ title: t('messages.noteTrashed'), type: 'success' })
            } catch {
                addToast({ title: t('messages.deleteNoteFailed'), type: 'error' })
            }
        },
        onError: () => {
            addToast({ title: t('messages.deleteNoteFailed'), type: 'error' })
        },
    })

    const archiveMutation = useArchiveNote(workspaceId, note, () => setIsMenuOpened(false))

    const updatePinnedMutation = useMutation({
        mutationFn: (pinned: boolean) => {
            if (!note.id) throw new Error('Missing required parameters')
            return updateNotePinned(workspaceId, note.id, pinned)
        },
        onSuccess: async () => {
            try {
                await invalidateNoteLists(queryClient)
                await queryClient.invalidateQueries({ queryKey: ['note', workspaceId, note.id] })
                setIsMenuOpened(false)
            } catch {
                addToast({ title: t('messages.updatePinnedFailed'), type: 'error' })
            }
        },
        onError: () => {
            addToast({ title: t('messages.updatePinnedFailed'), type: 'error' })
        },
    })

    const updateVisibilityMutation = useMutation({
        mutationFn: (visibility: Visibility) => {
            if (!note.id) throw new Error('Missing required parameters')
            return updateNoteVisibility(workspaceId, note.id, visibility)
        },
        onSuccess: async () => {
            try {
                await invalidateNoteLists(queryClient)
                await queryClient.invalidateQueries({ queryKey: ['note', workspaceId, note.id] })
                setIsMenuOpened(false)
            } catch {
                addToast({ title: t('messages.updateVisibilityFailed'), type: 'error' })
            }
        },
        onError: () => {
            addToast({ title: t('messages.updateVisibilityFailed'), type: 'error' })
        },
    })

    const handleDelete = () => {
        if (confirm(t('messages.confirmDelete'))) {
            deleteNoteMutation.mutate()
        }
    }

    const handleTogglePin = () => {
        updatePinnedMutation.mutate(!note.pinned)
    }

    // Restoring a version writes into the note's live room, so its history opens on the note's own page.
    const handleShowHistory = () => {
        setIsMenuOpened(false)
        navigate(`/workspaces/${workspaceId}/notes/${note.id}`, { state: { panel: 'history' } })
    }

    const handleOpenMenu = () => {
        setIsMenuOpened(prev => !prev)
    }

    useEffect(() => {
        if (!isLg || !isMenuOpened) return

        const handleClickOutside = (event: MouseEvent) => {
            const target = event.target as Node
            if (
                !(menuRef.current?.contains(target)) &&
                !(buttonRef.current?.contains(target))
            ) {
                setIsMenuOpened(false)
            }
        }

        document.addEventListener('pointerdown', handleClickOutside, true)
        return () => document.removeEventListener('pointerdown', handleClickOutside, true)
    }, [isMenuOpened, isLg])

    const sheet = !isLg

    const menuItems = (
        <>
            {isCreator && (
                <button className={menuItemClass(sheet)} onClick={handleTogglePin}>
                    <span className={menuIconClass()}>{note.pinned ? <PinOff size={16} /> : <Pin size={16} />}</span>
                    {note.pinned ? t("actions.unpin") : t("actions.pin")}
                </button>
            )}
            {isCreator && note.visibility !== "private" && (
                <button className={menuItemClass(sheet)} onClick={() => updateVisibilityMutation.mutate("private")}>
                    <span className={menuIconClass()}><Lock size={16} /></span>
                    {t("actions.makePrivate")}
                </button>
            )}
            {isCreator && note.visibility !== "workspace" && (
                <button className={menuItemClass(sheet)} onClick={() => updateVisibilityMutation.mutate("workspace")}>
                    <span className={menuIconClass()}><Building size={16} /></span>
                    {t("actions.makeWorkspace")}
                </button>
            )}
            {isCreator && note.visibility !== "public" && (
                <button className={menuItemClass(sheet)} onClick={() => updateVisibilityMutation.mutate("public")}>
                    <span className={menuIconClass()}><Globe2 size={16} /></span>
                    {t("actions.makePublic")}
                </button>
            )}
            <button className={menuItemClass(sheet)} onClick={handleShowHistory}>
                <span className={menuIconClass()}><History size={16} /></span>
                {t("actions.versionHistory")}
            </button>
            {isCreator && (
                <button className={menuItemClass(sheet)} disabled={archiveMutation.isPending} onClick={() => archiveMutation.mutate(!note.archived_at)}>
                    <span className={menuIconClass()}>{note.archived_at ? <ArchiveRestore size={16} /> : <Archive size={16} />}</span>
                    {note.archived_at ? t("actions.unarchive") : t("actions.archive")}
                </button>
            )}
            {isCreator && (
                <button className={menuItemClass(sheet, true)} onClick={handleDelete}>
                    <span className={menuIconClass(true)}><Trash2 size={16} /></span>
                    {t('actions.delete')}
                </button>
            )}
        </>
    )

    return (
        <>
            <div className="relative">
                <button
                    ref={buttonRef}
                    aria-label={t("files.more_actions")}
                    className="p-1 text-muted-foreground hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded-md"
                    onClick={handleOpenMenu}
                >
                    <Ellipsis size={16} />
                </button>
                {isLg && isMenuOpened && (
                    <div
                        ref={menuRef}
                        className={`absolute top-full end-0 min-w-[200px] overflow-y-auto z-dropdown ${menuSurfaceClass}`}
                    >
                        <div className={menuListClass}>
                            {menuItems}
                        </div>
                    </div>
                )}
            </div>

            <BottomSheet open={!isLg && isMenuOpened} onOpenChange={setIsMenuOpened}>
                <div className={menuListClass}>
                    {menuItems}
                </div>
            </BottomSheet>
        </>
    )
}

export default NoteCardMenu
