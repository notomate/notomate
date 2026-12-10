import { FC } from "react"
import NoteCard from "./NoteCard"
import { NoteData } from "@/api/note"
import useMediaQuery from "@/hooks/use-media-query"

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
    /** Lays the cards out in two masonry columns from Tailwind's `xl` breakpoint up. */
    masonryOnWide?: boolean
}

/** Deals items into columns in turn, so reading across the columns follows the list's order. */
const dealIntoColumns = <T,>(items: T[], count: number): T[][] =>
    Array.from({ length: count }, (_, col) => items.filter((_, idx) => idx % count === col))

const NoteList: FC<NoteListProps> = ({ notes, getLinkTo, maxNodes, showLink = true, linkKind, workspaceId, commentsReadOnly, showActions, onCreatorClick, getWorkspaceBadge, showPinned, masonryOnWide }) => {
    const isXl = useMediaQuery("(min-width: 1280px)")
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

    if (masonryOnWide && isXl) {
        return (
            <div className="px-4 grid grid-cols-2 gap-2 items-start">
                {dealIntoColumns(notes ?? [], 2).map((column, col) => (
                    <div key={col} className="flex flex-col gap-2 min-w-0">
                        {column.map(renderCard)}
                    </div>
                ))}
            </div>
        )
    }
    return (
        <div className="px-4 flex flex-col gap-2">
            {notes?.map(renderCard)}
        </div>
    )
}

export default NoteList
