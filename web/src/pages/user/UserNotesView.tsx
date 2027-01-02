import { ReactNode, useCallback, useEffect, useRef, useState } from "react"
import { useSearchParams } from "react-router-dom"
import { keepPreviousData, useInfiniteQuery, useQuery } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { Archive, Eye } from "lucide-react"
import type { NoteData } from "@/api/note"
import { getUserStats, searchUserNotes, type UserProfile } from "@/api/userProfile"
import type { Visibility } from "@/types/visibility"
import Avatar from "@/components/avatar/Avatar"
import { MAX_HEATMAP_WEEKS } from "@/components/homestats/ActivityHeatmap"
import NoteStats, { heatmapDay } from "@/components/homestats/NoteStats"
import LoadError from "@/components/loaderror/LoadError"
import NoteList from "@/components/notecard/NoteList"
import NoteListSkeleton from "@/components/notecard/NoteListSkeleton"
import FilterChip, { TagChip } from "@/components/notefilter/FilterChip"
import { FilteredNoteListLayout } from "@/components/notefilter/FilteredNoteListLayout"
import NoteFilterChips from "@/components/notefilter/NoteFilterChips"
import { NoteFilterOverlay } from "@/components/notefilter/NoteFilterPanel"
import TagFilterInput from "@/components/notefilter/TagFilterInput"
import { DEFAULT_NOTE_FILTERS, countActiveFilters, readFiltersFromUrl, toFilterParams, withinRange, writeFiltersToUrl, type NoteFilters } from "@/components/notefilter/note-filters"
import NoteCalendarView from "@/components/noteviews/NoteCalendarView"
import NoteMapView from "@/components/noteviews/NoteMapView"
import NoteSearchControls from "@/components/noteviews/NoteSearchControls"
import { VIEW_PAGE_SIZE, parseNoteView, type NoteView } from "@/components/noteviews/note-views"
import useMediaQuery, { useIsLg } from "@/hooks/use-media-query"
import useScrollRestore from "@/hooks/use-scroll-restore"
import { UserNotesCard, UserNotesSidebar } from "./UserProfile"
import { useCurrentUserStore } from "@/stores/current-user"
import { useWorkspaceStore } from "@/stores/workspace"

const PAGE_SIZE = 20

const sameTag = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()

/**
 * One user's notes that the viewer may see, as a list, calendar or map, with who
 * they are and their statistics. The search, filters and view are kept in the URL.
 */
const UserNotesView = ({ user }: { user: UserProfile }) => {
    const { t } = useTranslation()
    const viewer = useCurrentUserStore((state) => state.user)
    const workspaces = useWorkspaceStore((state) => state.workspaces)
    const isSelf = viewer?.id === user.id
    // Nobody else's private notes are ever here, and a visitor sees only public ones.
    const visibilities: Visibility[] = isSelf ? ["private", "workspace", "public"] : viewer ? ["workspace", "public"] : []
    const scrollRef = useRef<HTMLDivElement | null>(null)
    const observerRef = useRef<IntersectionObserver | null>(null)
    const [filterOpen, setFilterOpen] = useState(false)

    const [searchParams, setSearchParams] = useSearchParams()
    const [search, setSearch] = useState(searchParams.get("q") ?? "")
    const query = searchParams.get("q")?.trim() ?? ""
    const view = parseNoteView(searchParams.get("view"))
    const tags = searchParams.getAll("tag")
    const archived = isSelf && searchParams.has("archived")
    const visibility = visibilities.find((v) => v === searchParams.get("visibility"))
    const filters = readFiltersFromUrl(searchParams)
    const params = toFilterParams(filters)
    const activeCount = countActiveFilters(filters) + tags.length + (archived ? 1 : 0) + (visibility ? 1 : 0)
    const canReset = activeCount > 0 || filters.sort !== DEFAULT_NOTE_FILTERS.sort || filters.order !== DEFAULT_NOTE_FILTERS.order

    // Typing and filtering replace the history entry; switching views adds one,
    // so Back returns to the previous view rather than leaving the page.
    const updateParams = useCallback((change: (params: URLSearchParams) => void, replace = true) => {
        const next = new URLSearchParams(searchParams)
        change(next)
        setSearchParams(next, { replace })
    }, [searchParams, setSearchParams])
    const setView = (v: NoteView) => {
        if (v !== view) updateParams((p) => v === "list" ? p.delete("view") : p.set("view", v), false)
    }
    const changeFilters = (change: (params: URLSearchParams) => void) => {
        updateParams(change)
        scrollRef.current?.scrollTo({ top: 0 })
    }
    const setTags = (next: string[]) => changeFilters((p) => {
        p.delete("tag")
        next.forEach((s) => p.append("tag", s))
    })
    const toggleTag = (tag: string) =>
        setTags(tags.some((s) => sameTag(s, tag)) ? tags.filter((s) => !sameTag(s, tag)) : [...tags, tag])
    const setFilters = (patch: Partial<NoteFilters>) => changeFilters((p) => writeFiltersToUrl({ ...filters, ...patch }, p))
    const setArchived = (on: boolean) => changeFilters((p) => on ? p.set("archived", "1") : p.delete("archived"))
    const setVisibility = (v?: Visibility) => changeFilters((p) => v ? p.set("visibility", v) : p.delete("visibility"))
    const resetFilters = () => changeFilters((p) => {
        for (const key of ["tag", "archived", "visibility"]) p.delete(key)
        writeFiltersToUrl(DEFAULT_NOTE_FILTERS, p)
    })
    useEffect(() => {
        const timer = setTimeout(() => {
            const q = search.trim()
            if (q !== query) updateParams((p) => q ? p.set("q", q) : p.delete("q"))
        }, 300)
        return () => clearTimeout(timer)
    }, [search, query, updateParams])

    const base = { query, tags, archived, visibility }
    const stats = useQuery({ queryKey: ["home-stats", MAX_HEATMAP_WEEKS, "", user.id], queryFn: () => getUserStats(user.id, MAX_HEATMAP_WEEKS * 7), refetchOnMount: "always" })
    const results = useInfiniteQuery({
        queryKey: ["user-notes", user.id, "list", base, params],
        queryFn: ({ pageParam }) => searchUserNotes(user.id, { ...base, filters: params, pageNumber: pageParam, pageSize: PAGE_SIZE }),
        getNextPageParam: (last, all) => last.notes.length === PAGE_SIZE ? all.length + 1 : undefined,
        initialPageParam: 1,
        enabled: view === "list",
        placeholderData: keepPreviousData,
    })
    const notes = results.data?.pages.flatMap((p) => p.notes) ?? []
    useScrollRestore(scrollRef, view === "list" && notes.length > 0)

    const { hasNextPage, isFetchingNextPage, isPlaceholderData, fetchNextPage } = results
    const loadMoreRef = useCallback((node: HTMLDivElement | null) => {
        observerRef.current?.disconnect()
        if (node && hasNextPage && !isFetchingNextPage && !isPlaceholderData) {
            observerRef.current = new IntersectionObserver(
                (entries) => { if (entries[0].isIntersecting) fetchNextPage() },
                { root: scrollRef.current, rootMargin: "200px", threshold: 0.1 }
            )
            observerRef.current.observe(node)
        }
    }, [hasNextPage, isFetchingNextPage, isPlaceholderData, fetchNextPage])

    // From `lg` the user is in a column at the left edge, which stays in the list and calendar;
    // below it, in a card above the notes. Activity goes there where the side column doesn't show.
    const isLg = useIsLg()
    const isXl = useMediaQuery("(min-width: 1280px)")
    const profile = { user, detail: isSelf ? t("menu.myNotes") : undefined, stats: stats.data }
    const withSidebar = (page: ReactNode) => (
        <div className="h-full flex bg-neutral-50 dark:bg-neutral-950">
            {isLg && (
                <aside className="w-52 shrink-0 overflow-y-auto">
                    <UserNotesSidebar {...profile} />
                </aside>
            )}
            <div className="flex-1 min-w-0 h-full">{page}</div>
        </div>
    )

    // The map takes the whole page, with the user in a chip floating over it.
    const userChip = (
        <div className="inline-flex items-center gap-2 max-w-full ps-1 pe-3 py-1 rounded-full text-sm shadow bg-white dark:bg-neutral-900 text-muted-foreground">
            <Avatar name={user.name} avatarUrl={user.avatar_url} size={28} />
            <h1 className="min-w-0 truncate text-sm font-semibold text-heading">{user.name}</h1>
            {stats.data && <span className="shrink-0 text-xs">{t("pages.home.activityCell", { count: stats.data.notes })}</span>}
        </div>
    )

    // A note opens where the viewer may edit it, or read-only as Explore does.
    const workspaceOf = (note: NoteData) => workspaces.find((w) => w.id === note.workspace_id)
    const getLinkTo = (note: NoteData) =>
        workspaceOf(note) ? `/workspaces/${note.workspace_id}/notes/${note.id}` : `/explore/notes/${note.id}`
    const listProps = {
        showCreator: false,
        showPinned: true,
        showVisibility: !!viewer,
        getWorkspaceBadge: (note: NoteData) => {
            const workspace = workspaceOf(note)
            return workspace && { name: workspace.name, linkTo: `/workspaces/${workspace.id}` }
        },
        isReadOnly: (note: NoteData) => !workspaceOf(note),
        showActions: true,
    }

    const filterPanel = {
        filters,
        onChange: setFilters,
        onReset: resetFilters,
        canReset,
        contentFilters: true,
        tags: <TagFilterInput tags={tags} onChange={setTags} suggestions={stats.data?.tags ?? []} />,
        ...(isSelf && { archived, onArchivedChange: setArchived }),
        ...(visibilities.length > 0 && { visibilities, visibility, onVisibilityChange: setVisibility }),
    }
    const filterOverlay = <NoteFilterOverlay open={filterOpen} onOpenChange={setFilterOpen} {...filterPanel} />

    const controls = (floating?: boolean) => (
        <NoteSearchControls
            search={search}
            onSearchChange={setSearch}
            placeholder={isSelf ? t("pages.userNotes.searchMine") : t("pages.home.searchWorkspace", { name: user.name })}
            view={view}
            onViewChange={setView}
            filter={{ activeCount, open: filterOpen, onOpenChange: setFilterOpen }}
            chips={(floating || activeCount > 0) && (
                <>
                    {floating && userChip}
                    {archived && <FilterChip icon={Archive} label={t("common.archived")} removeLabel={t("common.clear")} onRemove={() => setArchived(false)} />}
                    {visibility && <FilterChip icon={Eye} label={t(`visibility.${visibility}`)} removeLabel={t("common.clear")} onRemove={() => setVisibility()} />}
                    {tags.map((tag) => <TagChip key={tag} tag={tag} onRemove={() => toggleTag(tag)} />)}
                    <NoteFilterChips filters={filters} onChange={setFilters} />
                </>
            )}
            floating={floating}
        />
    )

    if (view === "map") {
        return (
            <div className="h-full">
                <NoteMapView
                    queryKey={["user-notes", user.id, "map", base, params]}
                    fetchNotes={(bbox) => searchUserNotes(user.id, { ...base, filters: params, bbox, pageNumber: 1, pageSize: VIEW_PAGE_SIZE })}
                    getLinkTo={getLinkTo}
                    listProps={listProps}
                    controls={controls(true)}
                />
                {filterOverlay}
            </div>
        )
    }

    if (view === "calendar") {
        return withSidebar(
            <div ref={scrollRef} className="h-full overflow-auto bg-neutral-50 dark:bg-neutral-950">
                <div className="w-full max-w-6xl mx-auto px-4 pt-4 pb-8">
                    {!isLg && <div className="pb-2"><UserNotesCard {...profile} /></div>}
                    <div className="pb-2">{controls()}</div>
                    <NoteCalendarView
                        queryKey={["user-notes", user.id, "calendar", base, params]}
                        fetchNotes={async (range) => {
                            const inRange = withinRange(range, params)
                            if (!inRange) return { notes: [], pending: 0 }
                            return searchUserNotes(user.id, { ...base, filters: inRange, pageNumber: 1, pageSize: VIEW_PAGE_SIZE })
                        }}
                        getLinkTo={getLinkTo}
                        listProps={listProps}
                    />
                </div>
                {filterOverlay}
            </div>
        )
    }

    return withSidebar(
        <FilteredNoteListLayout
            scrollRef={scrollRef}
            header={!isXl && <UserNotesCard {...profile} showUser={!isLg} activity={heatmapDay(filters, setFilters)} />}
            controls={controls()}
            panel={filterPanel}
            filterOpen={filterOpen}
            onFilterOpenChange={setFilterOpen}
            side={<NoteStats hideEmpty stats={stats} tags={tags} onToggleTag={toggleTag} filters={filters} onFiltersChange={setFilters} />}
        >
            {results.isLoading ? (
                <NoteListSkeleton />
            ) : results.isError && !results.data ? (
                <LoadError onRetry={() => results.refetch()} />
            ) : notes.length === 0 ? (
                <div className="text-center text-muted-foreground py-16 text-sm">
                    {query || activeCount > 0 ? t("common.noResults") : t("pages.userNotes.noNotes")}
                </div>
            ) : (
                <div className={`transition-opacity ${isPlaceholderData ? "opacity-50" : ""}`} aria-busy={isPlaceholderData}>
                    <NoteList notes={notes} getLinkTo={getLinkTo} {...listProps} />
                    {results.isFetchNextPageError && !isFetchingNextPage
                        ? <LoadError onRetry={() => fetchNextPage()} />
                        : <div ref={loadMoreRef} className="h-px" />}
                    {isFetchingNextPage && <NoteListSkeleton count={3} />}
                </div>
            )}
        </FilteredNoteListLayout>
    )
}

export default UserNotesView
