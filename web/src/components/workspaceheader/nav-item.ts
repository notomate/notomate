import { cn } from "@/lib/utils"

/** A bordered tile; from `lg` a plain row like the settings page's sections. */
export const navItemClass = (active = false) => cn(
    "flex items-center gap-2 lg:gap-2.5 px-3 py-2 rounded-lg text-sm text-start transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 disabled:opacity-50 max-lg:border",
    active
        ? "max-lg:border-blue-300 max-lg:dark:border-blue-700 max-lg:bg-blue-50 max-lg:dark:bg-blue-900/30 max-lg:text-blue-700 max-lg:dark:text-blue-300 max-lg:hover:bg-blue-100 max-lg:dark:hover:bg-blue-900/50 lg:bg-neutral-200/70 lg:dark:bg-neutral-700 lg:font-medium lg:text-heading"
        : "max-lg:border-neutral-200 max-lg:dark:border-neutral-700 max-lg:bg-white max-lg:dark:bg-neutral-900 max-lg:text-gray-700 max-lg:dark:text-gray-200 max-lg:hover:bg-neutral-100 lg:text-muted-foreground lg:hover:bg-neutral-200/40 dark:hover:bg-neutral-800",
)

/** The column's title row: as tall as the search box, so the first item lines up with the first note. */
export const navTitleRowClass = "hidden lg:flex items-center gap-1 h-[42px] mb-2 ps-3"

export const navTitleClass = "flex-1 min-w-0 text-xl font-semibold text-gray-900 dark:text-gray-100 truncate"
