import { FC, ReactNode } from "react"
import { Link } from "react-router-dom"
import { useTranslation } from "react-i18next"
import { NoteData } from "@/api/note"
import NoteTime from "../notetime/NoteTime"
import Renderer from "@/components/renderer/Renderer"
import Avatar from "@/components/avatar/Avatar"
import NoteCardComments from "@/components/commentsidebar/NoteCardComments"
import { useNoteTodos } from "@/hooks/use-note-todos"
import NoteCardMenu from "./NoteCardMenu"
import { SquarePen, CornerDownRight, ArrowUpRight, Layers, Pin, Lock, Building, Globe2 } from "lucide-react"

/** As in the note menu. */
const VISIBILITY_ICON = { private: Lock, workspace: Building, public: Globe2 }

interface NoteCardProps {
    note: NoteData
    linkTo?: string
    showLink?: boolean
    /** Whether the link edits the note or just opens it on its own page. */
    linkKind?: "edit" | "open"
    parentNoteTitle?: string
    parentNoteLinkTo?: string
    workspaceId?: string
    commentsReadOnly?: boolean
    showComments?: boolean
    showActions?: boolean
    /** Buttons at the end of the header, before the note's menu. */
    actions?: ReactNode
    /** Shown below the content. */
    footer?: ReactNode
    /** Links the creator to the page of their notes. */
    linkCreator?: boolean
    /** Shows who can see the note, for lists that mix them. */
    showVisibility?: boolean
    /** Names the note's workspace, for lists that mix workspaces (the home page). */
    workspaceBadge?: { name: string, linkTo?: string }
    /** Marks a pinned note, for lists that mix pinned and unpinned notes. */
    showPinned?: boolean
    /** Whether that row names the creator. */
    showCreator?: boolean
    /** Whether to show the row above the content: creator, time, pin, workspace, parent and actions. */
    showHeader?: boolean
}

const NoteCard: FC<NoteCardProps> = ({ note, linkTo, showLink = true, linkKind = "edit", parentNoteTitle, parentNoteLinkTo, workspaceId, commentsReadOnly, showComments = true, showActions = false, actions, footer, linkCreator, showVisibility, workspaceBadge, showPinned, showHeader = true, showCreator = true }) => {
    const { t } = useTranslation()
    // Cards that open the note read-only, or don't open it at all, keep their to-dos read-only too.
    const { content, onToggleTodo } = useNoteTodos(note, showLink && linkKind === "edit")
    const creatorLinkTo = linkCreator && note.created_by_id ? `/users/${note.created_by_id}` : undefined
    const VisibilityIcon = note.visibility && VISIBILITY_ICON[note.visibility]
    const noteWorkspaceId = workspaceId || note.workspace_id
    return (
        <div className="relative bg-white dark:bg-neutral-800 border sm:shadow-sm dark:border-none rounded-lg flex flex-col gap-3 p-4">
            <>
                {/* Everything about the note on one row: creator, time, pin, workspace, parent, then actions. */}
                {showHeader && <div className="flex items-center gap-2 min-w-0 text-sm text-muted-foreground">
                    {showCreator && note.created_by && (creatorLinkTo ? (
                        <Link to={creatorLinkTo} title={t("common.filterByCreator")} className="shrink-0 rounded-full">
                            <Avatar name={note.created_by} avatarUrl={note.created_by_avatar_url} size={24} />
                        </Link>
                    ) : (
                        <Avatar name={note.created_by} avatarUrl={note.created_by_avatar_url} size={24} />
                    ))}
                    {showCreator && note.created_by && (creatorLinkTo ? (
                        <Link to={creatorLinkTo} title={t("common.filterByCreator")} className="min-w-0 font-medium text-start dark:text-gray-300 hover:text-gray-900 dark:hover:text-gray-100 hover:underline truncate max-w-[140px]">
                            {note.created_by}
                        </Link>
                    ) : (
                        <span className="min-w-0 font-medium dark:text-gray-300 truncate max-w-[140px]">
                            {note.created_by}
                        </span>
                    ))}
                    {showCreator && note.created_by && <span aria-hidden className="shrink-0">{"\u00b7"}</span>}
                    <span className="shrink-0 whitespace-nowrap"><NoteTime time={note.created_at ?? ""} /></span>
                    {showVisibility && note.visibility && VisibilityIcon && (
                        <span title={t(`visibility.${note.visibility}`)} className="shrink-0 flex items-center">
                            <VisibilityIcon size={14} aria-hidden />
                            <span className="sr-only">{t(`visibility.${note.visibility}`)}</span>
                        </span>
                    )}
                    {showPinned && note.pinned && (
                        <span title={t("common.pinned")} className="shrink-0 flex items-center">
                            <Pin size={14} aria-hidden />
                            <span className="sr-only">{t("common.pinned")}</span>
                        </span>
                    )}
                    {workspaceBadge && (
                        <span className="min-w-0 flex items-center gap-1 text-xs">
                            <Layers size={12} className="shrink-0" />
                            {workspaceBadge.linkTo ? (
                                <Link to={workspaceBadge.linkTo} className="hover:text-gray-700 dark:hover:text-gray-300 transition-colors truncate">
                                    {workspaceBadge.name}
                                </Link>
                            ) : (
                                <span className="truncate">{workspaceBadge.name}</span>
                            )}
                        </span>
                    )}
                    {note.parent_id && (
                        <span className="min-w-0 flex items-center gap-1 text-xs">
                            <CornerDownRight size={12} className="shrink-0" />
                            {parentNoteLinkTo ? (
                                <Link to={parentNoteLinkTo} className="hover:text-gray-700 dark:hover:text-gray-300 transition-colors truncate">
                                    {parentNoteTitle || note.parent_id}
                                </Link>
                            ) : (
                                <span className="truncate">{parentNoteTitle || note.parent_id}</span>
                            )}
                        </span>
                    )}
                    {(showLink || actions || (showActions && noteWorkspaceId && note.id)) && (
                        <div className="ms-auto shrink-0 flex items-center gap-1.5 -my-1">
                            {showLink && (
                                <Link to={linkTo || ""} title={linkKind === "open" ? t("actions.openNote") : t("actions.edit")} className="p-1 text-muted-foreground hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded-md">
                                    {linkKind === "open" ? <ArrowUpRight size={16} /> : <SquarePen size={16} />}
                                </Link>
                            )}
                            {actions}
                            {showActions && noteWorkspaceId && note.id && (
                                <NoteCardMenu note={note} workspaceId={noteWorkspaceId} />
                            )}
                        </div>
                    )}
                </div>}
                <div className="break-all w-full flex flex-col m-auto overflow-auto">
                    {content && (
                        <Renderer content={content} workspaceId={note.workspace_id} onToggleTodo={onToggleTodo} />
                    )}
                </div>
                {footer}
                {showComments && noteWorkspaceId && note.id && (
                    <NoteCardComments workspaceId={noteWorkspaceId} noteId={note.id} commentCount={note.comment_count} readOnly={commentsReadOnly} />
                )}
            </>
        </div>
    )
}

export default NoteCard
