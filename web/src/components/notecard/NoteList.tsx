import { FC } from "react"
import NoteCard from "./NoteCard"
import { NoteData } from "@/api/note"

interface NoteListProps {
    notes: NoteData[]
    getLinkTo?: (note: NoteData) => string
    showLink?: boolean
    linkKind?: "edit" | "open"
    maxNodes?: number
    workspaceId?: string
    commentsReadOnly?: boolean
    showActions?: boolean
    onCreatorClick?: (note: NoteData) => void
    getWorkspaceBadge?: (note: NoteData) => { name: string, linkTo?: string } | undefined
    showPinned?: boolean
}

const NoteList: FC<NoteListProps> = ({ notes, getLinkTo, maxNodes, showLink = true, linkKind, workspaceId, commentsReadOnly, showActions, onCreatorClick, getWorkspaceBadge, showPinned }) => {
    const renderCard = (note: NoteData, idx: number) => note ? (
        <NoteCard
            key={note.id || idx}
            note={note}
            linkTo={getLinkTo ? getLinkTo(note) : undefined}
            showLink={showLink}
            linkKind={linkKind}
            maxNodes={maxNodes}
            workspaceId={workspaceId}
            commentsReadOnly={commentsReadOnly}
            showActions={showActions}
            onCreatorClick={onCreatorClick}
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
