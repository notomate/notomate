import { ReactNode } from "react"
import { cn } from "@/lib/utils"

interface SettingsCardProps {
    title: ReactNode
    description?: ReactNode
    /** Button or status shown at the end of the header. */
    action?: ReactNode
    danger?: boolean
    children?: ReactNode
}

/** One group of related settings; every settings page is a stack of these. */
const SettingsCard = ({ title, description, action, danger = false, children }: SettingsCardProps) => (
    <section
        className={cn(
            "w-full min-w-0 rounded-xl border bg-white dark:bg-neutral-800 p-4 sm:p-5 flex flex-col gap-4",
            danger ? "border-red-200 dark:border-red-900/60" : "border-neutral-200 dark:border-neutral-700",
        )}
    >
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
            <h2 className="text-base font-semibold min-w-0">{title}</h2>
            {action && <div className="shrink-0">{action}</div>}
            {description && <p className="basis-full -mt-2 text-sm text-muted-foreground break-words">{description}</p>}
        </div>
        {children}
    </section>
)

export default SettingsCard
