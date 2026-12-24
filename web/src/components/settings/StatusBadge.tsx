import { ReactNode } from "react"
import { cn } from "@/lib/utils"

const toneClass = {
    neutral: "bg-neutral-100 text-neutral-600 dark:bg-neutral-700 dark:text-neutral-300",
    success: "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400",
    danger: "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300",
    info: "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300",
    accent: "bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-300",
}

const StatusBadge = ({ tone = "neutral", children }: { tone?: keyof typeof toneClass; children: ReactNode }) => (
    <span className={cn("shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium", toneClass[tone])}>
        {children}
    </span>
)

export default StatusBadge
