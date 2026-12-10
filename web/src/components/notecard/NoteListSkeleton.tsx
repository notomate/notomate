import { FC } from "react"
import NoteCardSkeleton from "./NoteCardSkeleton"

interface NoteListSkeletonProps {
    count?: number
    /** Matches NoteList's masonryOnWide. */
    masonryOnWide?: boolean
}

const NoteListSkeleton: FC<NoteListSkeletonProps> = ({ count = 6, masonryOnWide }) => {
    return (
        <div className={masonryOnWide ? "px-4 grid grid-cols-1 lg:grid-cols-2 gap-2 items-start" : "px-4 flex flex-col gap-2"}>
            {Array.from({ length: count }).map((_, idx) => (
                <NoteCardSkeleton key={idx} />
            ))}
        </div>
    )
}

export default NoteListSkeleton
