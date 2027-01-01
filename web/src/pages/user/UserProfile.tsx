import { useTranslation } from "react-i18next"
import type { HomeStats } from "@/api/home"
import type { UserProfile } from "@/api/userProfile"
import Avatar from "@/components/avatar/Avatar"
import { cn } from "@/lib/utils"
import ActivityHeatmap, { useFittingWeeks } from "@/components/homestats/ActivityHeatmap"

interface Profile {
    user: UserProfile
    /** Under the name. */
    detail?: string
    /** Undefined while loading. */
    stats?: HomeStats
}

/** How many notes the viewer finds here; keeps its height while loading. */
const NoteCount = ({ stats }: { stats?: HomeStats }) => {
    const { t } = useTranslation()
    return (
        <dl className="shrink-0 min-h-11">
            {stats && (
                <div className="flex flex-col-reverse justify-end">
                    <dt className="text-xs text-muted-foreground">{t("menu.notes")}</dt>
                    <dd className="text-lg leading-7 font-semibold tabular-nums text-heading">{stats.notes}</dd>
                </div>
            )}
        </dl>
    )
}

/** Whose notes a page lists, at the top of its left column. */
export const UserNotesSidebar = ({ user, detail, stats }: Profile) => {
    return (
        <div className="ps-4 pt-4 pb-2">
            <div className="px-3">
                <Avatar name={user.name} avatarUrl={user.avatar_url} size={72} />
                <h1 className="mt-3 text-xl font-semibold text-heading break-words line-clamp-2">{user.name}</h1>
                {detail && <p className="text-sm text-muted-foreground truncate">{detail}</p>}
                <div className="mt-3"><NoteCount stats={stats} /></div>
            </div>
        </div>
    )
}

interface UserNotesCardProps extends Profile {
    /** Off where the left column shows the user already. */
    showUser?: boolean
    /** The day picked in the heatmap and how to pick one; without it there is no heatmap. */
    activity?: { selectedDay: string | null, onSelectDay: (day: string | null) => void }
}

/** The same above the notes, for screens without the left column, with the user's activity. */
export const UserNotesCard = ({ user, detail, stats, showUser = true, activity }: UserNotesCardProps) => {
    const { ref, weeks } = useFittingWeeks()
    return (
        <div className={cn("rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 p-4 flex flex-col gap-4", activity && "pb-3")}>
            {showUser && (
                <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
                    <div className="flex-1 min-w-[10rem] flex items-center gap-3">
                        <Avatar name={user.name} avatarUrl={user.avatar_url} size={56} />
                        <div className="min-w-0">
                            <h1 className="text-xl font-semibold text-heading truncate">{user.name}</h1>
                            {detail && <p className="text-sm text-muted-foreground truncate">{detail}</p>}
                        </div>
                    </div>
                    <NoteCount stats={stats} />
                </div>
            )}
            {activity && (
                <div ref={ref}>
                    {stats
                        ? <ActivityHeatmap activity={stats.activity} weekCount={weeks} {...activity} />
                        : <div className="h-44 animate-pulse rounded bg-neutral-100 dark:bg-neutral-800" />}
                </div>
            )}
        </div>
    )
}
