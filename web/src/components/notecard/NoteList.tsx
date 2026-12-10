import { FC } from "react"
import NoteCard from "./NoteCard"
import { NoteData } from "@/api/note"
import { cn } from "@/lib/utils"

/** Classes that lay a list out as one row that scrolls sideways on wide screens. */
export const WIDE_ROW_CLASS = "lg:flex-row lg:items-start lg:overflow-x-auto lg:snap-x lg:scroll-px-4 lg:pb-2"
export const WIDE_ROW_ITEM_CLASS = "lg:w-72 lg:shrink-0 lg:snap-start"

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
    /** Lays the cards out in one sideways-scrolling row on wide screens. */
    rowOnWide?: boolean
}

const NoteList: FC<NoteListProps> = ({ notes, getLinkTo, maxNodes, showLink = true, linkKind, workspaceId, commentsReadOnly, showActions, onCreatorClick, getWorkspaceBadge, rowOnWide }) => {
    return (
        <div className={cn("px-4 flex flex-col gap-2", rowOnWide && WIDE_ROW_CLASS)}>
            {notes?.map((note: NoteData, idx: number) => {
                if (!note) return null
                const card = (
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
                return rowOnWide ? <div key={note.id || idx} className={WIDE_ROW_ITEM_CLASS}>{card}</div> : card
            })}
        </div>
    )
}

export default NoteList