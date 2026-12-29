import { Fragment, ReactNode, useState } from "react"
import { Link } from "react-router-dom"
import { useTranslation } from "react-i18next"
import { ArrowLeft, Search, X } from "lucide-react"
import { cn } from "@/lib/utils"
import HeaderAction from "./HeaderAction"

interface SectionPageProps {
    title: ReactNode
    /** The pages above this one, outermost first. One without a `to` is plain text. */
    parents?: { label: ReactNode, to?: string }[]
    /** A search box in the header; on phones an icon that opens it over the title. */
    search?: { value: string, onChange: (value: string) => void, placeholder: string }
    /** HeaderActions and the like, at the end of the header. */
    actions?: ReactNode
    /** Of the scrolling area below the header. */
    className?: string
    children: ReactNode
}

/**
 * A workspace section page: the same header on all of them, which stays in place
 * while the page scrolls below it. From `lg` its title lines up with the workspace
 * name in WorkspaceNav.
 */
const SectionPage = ({ title, parents = [], search, actions, className, children }: SectionPageProps) => {
    const { t } = useTranslation()
    const [searchOpen, setSearchOpen] = useState(false)
    const backTo = parents[parents.length - 1]?.to

    const searchBox = (inputClassName: string, autoFocus = false) => search && (
        <>
            <Search size={16} className="shrink-0 text-icon" />
            <input
                type="text"
                autoFocus={autoFocus}
                value={search.value}
                onChange={(e) => search.onChange(e.target.value)}
                placeholder={search.placeholder}
                aria-label={search.placeholder}
                className={cn("min-w-0 bg-transparent text-sm text-foreground placeholder:text-placeholder outline-none", inputClassName)}
            />
        </>
    )
    const searchBoxClass = "items-center gap-2 h-9 px-3 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 focus-within:border-neutral-400 dark:focus-within:border-neutral-500"

    return (
        <div className="flex flex-col w-full h-full min-h-0">
            <header data-section-header className="shrink-0 flex items-center gap-2 h-14 lg:h-[74px] px-4 border-b border-neutral-200 dark:border-neutral-700">
                {search && searchOpen && (
                    <div className={cn("flex sm:hidden flex-1 min-w-0 pe-1", searchBoxClass)}>
                        {searchBox("flex-1", true)}
                        <button
                            type="button"
                            onClick={() => { search.onChange(""); setSearchOpen(false) }}
                            aria-label={t("common.close")}
                            className="shrink-0 p-1.5 rounded-md text-icon hover:bg-icon-hover"
                        >
                            <X size={16} />
                        </button>
                    </div>
                )}
                <div className={cn("flex flex-1 items-center gap-2 min-w-0", searchOpen && "max-sm:hidden")}>
                    {/* Phones have no room for the whole path: an arrow takes the first page's place. */}
                    {backTo && (
                        <Link to={backTo} aria-label={t("actions.back")} className="sm:hidden shrink-0 p-2 -ms-2 rounded-md text-icon hover:bg-icon-hover">
                            <ArrowLeft size={18} className="rtl:rotate-180" />
                        </Link>
                    )}
                    <div className="flex flex-1 items-center gap-2 min-w-0 text-lg lg:text-xl font-semibold text-heading">
                        {parents.map(({ label, to }, i) => (
                            <Fragment key={i}>
                                {to
                                    ? <Link to={to} className={cn("hover:underline", i === 0 ? "shrink-0 max-sm:hidden" : "min-w-0 truncate")}>{label}</Link>
                                    : <span className="shrink-0">{label}</span>}
                                <span aria-hidden className={cn("shrink-0 font-normal opacity-40", to && i === 0 && "max-sm:hidden")}>/</span>
                            </Fragment>
                        ))}
                        <h1 className={cn("text-lg lg:text-xl font-semibold truncate", parents.length > 1 ? "shrink-0" : "min-w-0")}>{title}</h1>
                    </div>
                </div>
                {(search || actions) && (
                    <div className={cn("flex shrink-0 items-center gap-1", searchOpen && "max-sm:hidden")}>
                        {search && <div className={cn("hidden sm:flex me-1", searchBoxClass)}>{searchBox("w-32 xl:w-48")}</div>}
                        {search && <HeaderAction icon={Search} label={search.placeholder} onClick={() => setSearchOpen(true)} className="sm:hidden" />}
                        {actions}
                    </div>
                )}
            </header>
            <div className={cn("flex-1 min-h-0 overflow-y-auto px-4 pt-4 pb-6", className)}>
                {children}
            </div>
        </div>
    )
}

export default SectionPage
