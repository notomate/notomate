import { Link } from "react-router-dom"
import type { LucideIcon } from "lucide-react"
import { cn } from "@/lib/utils"

interface HeaderActionProps {
    icon: LucideIcon
    label: string
    /** Shows only the icon at every width. */
    iconOnly?: boolean
    /** A link instead of a button. */
    to?: string
    onClick?: () => void
    disabled?: boolean
    danger?: boolean
    /** Tooltip, when it says more than the label. */
    title?: string
    className?: string
}

/** A button or link in a SectionPage header: an icon, with its label where there is room. */
const HeaderAction = ({ icon: Icon, label, iconOnly, to, onClick, disabled, danger, title = label, className }: HeaderActionProps) => {
    const classes = cn(
        "shrink-0 inline-flex items-center justify-center gap-2 h-9 min-w-9 px-2 rounded-lg text-sm whitespace-nowrap transition-colors hover:bg-icon-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 disabled:opacity-50 disabled:pointer-events-none",
        danger ? "text-red-500 dark:text-red-400" : "text-muted-foreground",
        !iconOnly && "sm:px-3 lg:max-xl:px-2",
        className,
    )
    const content = (
        <>
            <Icon size={18} className="shrink-0" />
            {/* From lg the page shares its width with two columns of links, so there is less room than on a tablet. */}
            {!iconOnly && <span className="hidden sm:inline lg:max-xl:hidden">{label}</span>}
        </>
    )
    return to
        ? <Link to={to} title={title} aria-label={label} className={classes}>{content}</Link>
        : <button type="button" onClick={onClick} disabled={disabled} title={title} aria-label={label} className={classes}>{content}</button>
}

export default HeaderAction
