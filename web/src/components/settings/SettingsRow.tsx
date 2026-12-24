import { ReactNode } from "react"

interface SettingsRowProps {
    label: ReactNode
    children: ReactNode
}

/** A labelled setting: label beside the control, or above it on phones. */
const SettingsRow = ({ label, children }: SettingsRowProps) => (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-6 py-4 first:pt-0 last:pb-0">
        <div className="sm:w-32 shrink-0 text-sm font-medium text-muted-foreground">{label}</div>
        <div className="flex-1 min-w-0">{children}</div>
    </div>
)

export default SettingsRow
