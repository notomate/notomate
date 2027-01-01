import { MutableRefObject, ReactNode } from "react"
import { cn } from "@/lib/utils"
import useMediaQuery from "@/hooks/use-media-query"
import { NoteFilterOverlay, NoteFilterPanel, type NoteFilterPanelProps } from "./NoteFilterPanel"

interface FilteredNoteListLayoutProps {
    scrollRef: MutableRefObject<HTMLDivElement | null>
    /** Page title and links: above the search row, scrolling with the list; from `lg` a left column that stays in view. */
    nav?: ReactNode
    /** Above the notes and the side column, as wide as both. */
    header?: ReactNode
    /** The search row, see NoteSearchControls. */
    controls: ReactNode
    panel: Omit<NoteFilterPanelProps, "sheet" | "onClose">
    filterOpen: boolean
    onFilterOpenChange: (open: boolean) => void
    /** Beside the notes from `xl`, staying in view as they scroll; not shown below it. */
    side?: ReactNode
    children: ReactNode
}

/**
 * The note list pages' frame: links at the left edge, then the notes and a side
 * column, centered together in the space that is left. From `xl` the
 * filter panel takes the side column's place; below it, it slides over the page.
 */
export function FilteredNoteListLayout({
    scrollRef, nav, header, controls, panel, filterOpen, onFilterOpenChange, side, children,
}: FilteredNoteListLayoutProps) {
    const isXl = useMediaQuery("(min-width: 1280px)")
    const filterColumn = filterOpen && isXl
    const showSide = !!side && isXl

    return (
        <div ref={scrollRef} className="h-full overflow-auto bg-neutral-50 dark:bg-neutral-950">
            <div className="lg:flex lg:items-start">
                {nav && <div className="lg:w-52 lg:shrink-0 lg:sticky lg:top-0 lg:max-h-svh lg:overflow-y-auto">{nav}</div>}
                <div className={cn(
                    "flex-1 min-w-0 mx-auto grid items-start",
                    (filterColumn || showSide) && "lg:max-w-[calc(600px+19rem)] grid-cols-[minmax(0,1fr)_19rem]",
                    !(filterColumn || showSide) && "grid-cols-1 lg:max-w-[600px]",
                )}>
                    {header && <div className={cn("col-span-full min-w-0 px-4 pt-4", nav && "max-lg:pt-3")}>{header}</div>}
                    <div className={cn("min-w-0 pt-4 pb-6", nav && "max-lg:pt-2", header && "pt-2")}>
                        <div className="px-4 pb-2">{controls}</div>
                        {children}
                    </div>
                    {/* Both columns pad their sides by 1rem; the margin leaves one of the two between them. */}
                    {filterColumn ? (
                        <div className="min-w-0 -ms-4 px-4 pt-4 pb-8 sticky top-0 max-h-svh overflow-y-auto hide-scrollbar">
                            <div className="rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 p-4">
                                <NoteFilterPanel {...panel} onClose={() => onFilterOpenChange(false)} />
                            </div>
                        </div>
                    ) : showSide && (
                        <div className="min-w-0 -ms-4 pt-4 pb-8 sticky top-0 max-h-svh overflow-y-auto hide-scrollbar">{side}</div>
                    )}
                </div>
            </div>
            <NoteFilterOverlay open={filterOpen && !isXl} onOpenChange={onFilterOpenChange} {...panel} />
        </div>
    )
}
