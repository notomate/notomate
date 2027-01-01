import { FC } from "react"
import NoteCard from "./NoteCard"
import { NoteData } from "@/api/note"

interface NoteListProps {
    notes: NoteData[]
    getLinkTo?: (note: NoteData) => string
    showLink?: boolean
    linkKind?: "edit" | "open"
    workspaceId?: string
    /** False on a page of one user's notes, which needn't name them on every card. */
    showCreator?: boolean
    commentsReadOnly?: boolean
    showActions?: boolean
    /** Notes that only open, without edits, comments or actions, in a list that mixes them with others. */
    isReadOnly?: (note: NoteData) => boolean
    showVisibility?: boolean
    /** Whether a note's creator leads to their notes. */
    linkCreator?: boolean
    getWorkspaceBadge?: (note: NoteData) => { name: string, linkTo?: string } | undefined
    showPinned?: boolean
}

const NoteList: FC<NoteListProps> = ({ notes, getLinkTo, showLink = true, linkKind, workspaceId, showCreator, commentsReadOnly, showActions, linkCreator, isReadOnly, showVisibility, getWorkspaceBadge, showPinned }) => {
    const renderCard = (note: NoteData, idx: number) => note ? (
        <NoteCard
            key={note.id || idx}
            note={note}
            linkTo={getLinkTo ? getLinkTo(note) : undefined}
            showLink={showLink}
            linkKind={isReadOnly?.(note) ? "open" : linkKind}
            workspaceId={workspaceId}
            showCreator={showCreator}
            commentsReadOnly={isReadOnly?.(note) || commentsReadOnly}
            showActions={showActions && !isReadOnly?.(note)}
            linkCreator={linkCreator}
            showVisibility={showVisibility}
            workspaceBadge={getWorkspaceBadge?.(note)}
            showPinned={showPinned}
        />
    ) : null

    return (
        <div className="px-4 flex flex-col gap-2">
            {notes?.map(renderCard)}
        </div>
    )
}

export default NoteList
