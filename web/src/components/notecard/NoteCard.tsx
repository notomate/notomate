import { FC } from "react"
import { Link } from "react-router-dom"
import { useTranslation } from "react-i18next"
import { NoteData } from "@/api/note"
import NoteTime from "../notetime/NoteTime"
import Renderer from "@/components/renderer/Renderer"
import Avatar from "@/components/avatar/Avatar"
import NoteCardComments from "@/components/commentsidebar/NoteCardComments"
import NoteCardMenu from "./NoteCardMenu"
import { SquarePen, CornerDownRight, ArrowUpRight, Layers, Pin } from "lucide-react"

interface NoteCardProps {
    note: NoteData
    linkTo?: string
    showLink?: boolean
    /** Whether the link edits the note or just opens it on its own page. */
    linkKind?: "edit" | "open"
    maxNodes?: number
    parentNoteTitle?: string
    parentNoteLinkTo?: string
    workspaceId?: string
    commentsReadOnly?: boolean
    showActions?: boolean
    /** Makes the creator clickable, e.g. to filter a list by that creator. */
    onCreatorClick?: (note: NoteData) => void
    /** Names the note's workspace, for lists that mix workspaces (the home page). */
    workspaceBadge?: { name: string, linkTo?: string }
    /** Marks a pinned note, for lists that mix pinned and unpinned notes. */
    showPinned?: boolean
}

const NoteCard: FC<NoteCardProps> = ({ note, linkTo, showLink = true, linkKind = "edit", maxNodes, parentNoteTitle, parentNoteLinkTo, workspaceId, commentsReadOnly, showActions = false, onCreatorClick, workspaceBadge, showPinned }) => {
    const { t } = useTranslation()
    const commentsWorkspaceId = workspaceId || note.workspace_id
    return (
        <div className="relative bg-white dark:bg-neutral-800 border sm:shadow-sm dark:border-none rounded-lg flex flex-col gap-3 p-4">
            <>
                {showPinned && note.pinned && (
                    <div className="flex items-center gap-1 text-xs text-muted-foreground">
                        <Pin size={12} className="shrink-0" />
                        <span>{t("common.pinned")}</span>
                    </div>
                )}
                {workspaceBadge && (
                    <div className="flex items-center gap-1 text-xs text-muted-foreground">
                        <Layers size={12} className="shrink-0" />
                        {workspaceBadge.linkTo ? (
                            <Link to={workspaceBadge.linkTo} className="hover:text-gray-700 dark:hover:text-gray-300 transition-colors truncate max-w-[240px]">
                                {workspaceBadge.name}
                            </Link>
                        ) : (
                            <span className="truncate max-w-[240px]">{workspaceBadge.name}</span>
                        )}
                    </div>
                )}
                {note.parent_id && (
                    <div className="flex items-center gap-1 text-xs text-muted-foreground">
                        <CornerDownRight size={12} />
                        {parentNoteLinkTo ? (
                            <Link to={parentNoteLinkTo} className="hover:text-gray-700 dark:hover:text-gray-300 transition-colors truncate max-w-[200px]">
                                {parentNoteTitle || note.parent_id}
                            </Link>
                        ) : (
                            <span className="truncate max-w-[200px]">{parentNoteTitle || note.parent_id}</span>
                        )}
                    </div>
                )}
                <div className="flex items-start gap-2 text-muted-foreground">
                    <div className="flex items-center gap-2 min-w-0">
                        {note.created_by && (onCreatorClick && note.created_by_id ? (
                            <button type="button" onClick={() => onCreatorClick(note)} title={t("common.filterByCreator")} className="shrink-0 rounded-full">
                                <Avatar name={note.created_by} avatarUrl={note.created_by_avatar_url} size={32} />
                            </button>
                        ) : (
                            <Avatar name={note.created_by} avatarUrl={note.created_by_avatar_url} size={32} />
                        ))}
                        <div className="flex flex-col min-w-0">
                            {note.created_by && (onCreatorClick && note.created_by_id ? (
                                <button type="button" onClick={() => onCreatorClick(note)} title={t("common.filterByCreator")} className="font-medium text-start text-muted-foreground dark:text-gray-300 hover:text-gray-900 dark:hover:text-gray-100 hover:underline truncate max-w-[140px]">
                                    {note.created_by}
                                </button>
                            ) : (
                                <span className="font-medium text-muted-foreground dark:text-gray-300 truncate max-w-[140px]">
                                    {note.created_by}
                                </span>
                            ))}
                            <NoteTime time={note.created_at ?? ""} />
                        </div>
                    </div>
                    {(showLink || (showActions && workspaceId && note.id)) && (
                        <div className="ms-auto shrink-0 flex items-center gap-1.5 p-1">
                            {showLink && (
                                <Link to={linkTo || ""} title={linkKind === "open" ? t("actions.openNote") : t("actions.edit")} className="p-1 text-muted-foreground hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded-md">
                                    {linkKind === "open" ? <ArrowUpRight size={16} /> : <SquarePen size={16} />}
                                </Link>
                            )}
                            {showActions && workspaceId && note.id && (
                                <NoteCardMenu note={note} workspaceId={workspaceId} />
                            )}
                        </div>
                    )}
                </div>
                <div className="break-all w-full flex flex-col m-auto overflow-auto">
                    {note.content && (
                        <Renderer content={note.content} maxNodes={maxNodes} workspaceId={note.workspace_id} />
                    )}
                </div>
                {commentsWorkspaceId && note.id && (
                    <NoteCardComments workspaceId={commentsWorkspaceId} noteId={note.id} commentCount={note.comment_count} readOnly={commentsReadOnly} />
                )}
            </>
        </div>
    )
}

export default NoteCard
