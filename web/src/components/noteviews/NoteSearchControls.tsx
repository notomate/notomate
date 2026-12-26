import { ReactNode } from "react"
import { cn } from "@/lib/utils"
import useMediaQuery from "@/hooks/use-media-query"
import { NoteFilterButton } from "@/components/notefilter/NoteFilterPanel"
import NoteSearchInput from "./NoteSearchInput"
import NoteViewSwitch from "./NoteViewSwitch"
import type { NoteView } from "./note-views"

interface NoteSearchControlsProps {
    search: string
    onSearchChange: (search: string) => void
    placeholder: string
    view: NoteView
    onViewChange: (view: NoteView) => void
    filter: { activeCount: number, open: boolean, onOpenChange: (open: boolean) => void }
    /** Before the search box from `xl`, where it is a select; after it below, where it is an icon. */
    workspaceSwitch?: ReactNode
    /** The active filters, on their own line. */
    chips?: ReactNode
    /** Floating over a map: gives the controls a shadow. */
    floating?: boolean
}

/** The row above the notes, the same on every page and view: search box, view switch and filter button. */
const NoteSearchControls = ({ search, onSearchChange, placeholder, view, onViewChange, filter, workspaceSwitch, chips, floating }: NoteSearchControlsProps) => {
    const isXl = useMediaQuery("(min-width: 1280px)")
    return (
        <div className="flex flex-wrap items-center gap-2">
            {isXl && workspaceSwitch}
            <NoteSearchInput value={search} onChange={onSearchChange} placeholder={placeholder} floating={floating} className={cn("flex-1", floating ? "min-w-[8rem]" : "min-w-0")} />
            {!isXl && workspaceSwitch}
            <NoteViewSwitch value={view} onChange={onViewChange} floating={floating} boxed />
            <NoteFilterButton activeCount={filter.activeCount} pressed={filter.open} onClick={() => filter.onOpenChange(!filter.open)} floating={floating} boxed />
            {chips && <div className="basis-full min-w-0 flex flex-wrap items-center gap-1.5">{chips}</div>}
        </div>
    )
}

export default NoteSearchControls
