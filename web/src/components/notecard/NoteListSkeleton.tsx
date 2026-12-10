import { FC } from "react"
import NoteCardSkeleton from "./NoteCardSkeleton"
import { WIDE_ROW_CLASS, WIDE_ROW_ITEM_CLASS } from "./NoteList"
import { cn } from "@/lib/utils"

interface NoteListSkeletonProps {
    count?: number
    rowOnWide?: boolean
}

const NoteListSkeleton: FC<NoteListSkeletonProps> = ({ count = 6, rowOnWide }) => {
    return (
        <div className={cn("px-4 flex flex-col gap-2", rowOnWide && WIDE_ROW_CLASS)}>
            {Array.from({ length: count }).map((_, idx) => (
                rowOnWide
                    ? <div key={idx} className={WIDE_ROW_ITEM_CLASS}><NoteCardSkeleton /></div>
                    : <NoteCardSkeleton key={idx} />
            ))}
        </div>
    )
}

export default NoteListSkeleton