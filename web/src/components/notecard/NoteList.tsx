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
}

const NoteList: FC<NoteListProps> = ({ notes, getLinkTo, maxNodes, showLink = true, linkKind, workspaceId, commentsReadOnly, showActions, onCreatorClick, getWorkspaceBadge }) => {
    return (
        <div className="px-4 flex flex-col gap-2">
            {notes?.map((note: NoteData, idx: number) => {
                if (!note) return null
                return (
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
                    />
                )
            })}
        </div>
    )
}

export default NoteList