import { ReactNode, useCallback, useEffect, useRef, useState } from "react"
import { Navigate, useSearchParams } from "react-router-dom"
import { keepPreviousData, useInfiniteQuery, useQueries, useQuery } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { Activity, BarChart3, Hash, Layers, ListTodo, type LucideIcon } from "lucide-react"
import { getHome, getHomeStats } from "@/api/home"
import { searchHome, type TagCount } from "@/api/search"
import type { NoteData } from "@/api/note"
import { cn } from "@/lib/utils"
import useMediaQuery, { useIsLg } from "@/hooks/use-media-query"
import useDocumentTitle from "@/hooks/use-document-title"
import CreatorFilterChip from "@/components/notecard/CreatorFilterChip"
import { SelectField } from "@/components/ui/select-field"
import { getWorkspaceMembers } from "@/api/workspace"
import LoadError from "@/components/loaderror/LoadError"
import NoteList from "@/components/notecard/NoteList"
import NoteListSkeleton from "@/components/notecard/NoteListSkeleton"
import { Skeleton } from "@/components/ui/skeleton"
import NoteSearchInput from "@/components/noteviews/NoteSearchInput"
import ActivityHeatmap, { HEATMAP_WEEKS } from "@/components/homestats/ActivityHeatmap"
import FilterChip, { TagChip } from "@/components/notefilter/FilterChip"
import { NoteFilterButton, NoteFilterDrawer, NoteFilterPanel, NoteFilterSheet } from "@/components/notefilter/NoteFilterPanel"
import TagFilterInput from "@/components/notefilter/TagFilterInput"
import { DEFAULT_NOTE_FILTERS, countActiveFilters, readFiltersFromUrl, toFilterParams, withinRange, writeFiltersToUrl, type NoteFilters } from "@/components/notefilter/note-filters"
import { BlockKindBars, TaskMeter } from "@/components/homestats/BlockStats"
import NoteCalendarView from "@/components/noteviews/NoteCalendarView"
import NoteMapView from "@/components/noteviews/NoteMapView"
import HomeFilterChips from "./HomeFilterChips"
import WorkspaceSwitch from "./WorkspaceSwitch"
import { useWorkspaceStore } from "@/stores/workspace"
import NoteViewSwitch from "@/components/noteviews/NoteViewSwitch"
import { VIEW_PAGE_SIZE, parseNoteView, type NoteView } from "@/components/noteviews/note-views"

const SEARCH_PAGE_SIZE = 20
/** SelectField value for "no creator filter"; Radix reserves "". */
const ALL_CREATORS = "__all__"

const Section = ({ icon: Icon, title, className, headerClassName, children }: { icon: LucideIcon, title: string, className?: string, headerClassName?: string, children: ReactNode }) => (
    <section className={cn("flex flex-col gap-2 min-w-0", className)}>
        <div className={cn("px-4 flex items-center gap-2 text-gray-700 dark:text-gray-200", headerClassName)}>
            <Icon size={16} className="shrink-0 text-muted-foreground" />
            <h2 className="text-sm font-semibold leading-normal truncate">{title}</h2>
        </div>
        {children}
    </section>
)

const Card = ({ children }: { children: ReactNode }) => (
    <div className="mx-4 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 p-3">
        {children}
    </div>
)

const Empty = ({ children }: { children: ReactNode }) => (
    <p className="px-4 py-6 text-center text-sm text-muted-foreground">{children}</p>
)

const sameTag = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()

/** The most used tags, as shortcuts that filter the notes; `row` keeps them on one line that scrolls sideways. */
const TagShortcuts = ({ tags, selected, onToggle, row }: { tags: TagCount[], selected: string[], onToggle: (tag: string) => void, row?: boolean }) => (
    <div className={cn("px-4 flex gap-1.5", row ? "overflow-x-auto hide-scrollbar" : "flex-wrap")}>
        {tags.map(({ tag, count }) => {
            const active = selected.some((s) => sameTag(s, tag))
            return (
                <button
                    key={tag}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onToggle(tag)}
                    className={cn(
                        "inline-flex items-center gap-1 rounded-full text-xs transition-colors",
                        row ? "shrink-0 max-w-[12rem] px-2.5 py-1.5" : "max-w-full px-2 py-1",
                        active
                            ? "bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300"
                            : "bg-neutral-200/60 text-gray-700 hover:bg-neutral-200 dark:bg-neutral-800 dark:text-gray-300 dark:hover:bg-neutral-700",
                    )}
                >
                    <span className="truncate">#{tag}</span>
                    <span className="shrink-0 tabular-nums opacity-60">{count}</span>
                </button>
            )
        })}
    </div>
)

/**
 * The home page: recent and pinned notes of every workspace the user belongs
 * to, or of a picked one, and a search across them by keyword and by a
 * workspace's filters.
 */
const HomePage = () => {
    const { t } = useTranslation()
    const isLg = useIsLg()
    const isXl = useMediaQuery("(min-width: 1280px)")
    useDocumentTitle(t("menu.home"))
    const scrollRef = useRef<HTMLDivElement | null>(null)
    const observerRef = useRef<IntersectionObserver | null>(null)

    // The keywords live in the URL so going back to the page keeps the search.
    const [searchParams, setSearchParams] = useSearchParams()
    const [search, setSearch] = useState(searchParams.get("q") ?? "")
    const query = searchParams.get("q")?.trim() ?? ""
    // The view lives in the URL too (?view=calendar|map), like a workspace's notes.
    const view = parseNoteView(searchParams.get("view"))
    // So do the filters, under the names a workspace's notes use: ?tag=a&tag=b, all
    // required, ?creator=id and those of the filter panel.
    const tags = searchParams.getAll("tag")
    const creatorId = searchParams.get("creator") ?? ""
    const noteFilters = readFiltersFromUrl(searchParams)
    const filters = toFilterParams(noteFilters)
    // The day picked in the heatmap: a custom range of one day of creation.
    const { sort, order, datePreset, dateField, customFrom, customTo, blockKinds } = noteFilters
    const date = datePreset === "custom" && dateField === "created" && customFrom === customTo ? customFrom : ""
    const activeCount = countActiveFilters(noteFilters) + tags.length + (creatorId ? 1 : 0)
    const canReset = activeCount > 0 || sort !== DEFAULT_NOTE_FILTERS.sort || order !== DEFAULT_NOTE_FILTERS.order
    const filtering = query !== "" || canReset
    const [filterOpen, setFilterOpen] = useState(false)

    // ?workspace=id narrows the page to one workspace; one the user is no longer in is ignored.
    const { workspaces, isFetched } = useWorkspaceStore()
    const workspaceParam = searchParams.get("workspace") ?? ""
    const workspace = workspaces.find((w) => w.id === workspaceParam)
    const workspaceId = isFetched ? workspace?.id ?? "" : workspaceParam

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
    const scrollToTop = () => scrollRef.current?.scrollTo({ top: 0 })
    const setTags = (next: string[]) => {
        updateParams((p) => {
            p.delete("tag")
            next.forEach((s) => p.append("tag", s))
        })
        scrollToTop()
    }
    const toggleTag = (tag: string) =>
        setTags(tags.some((s) => sameTag(s, tag)) ? tags.filter((s) => !sameTag(s, tag)) : [...tags, tag])
    const setFilters = (patch: Partial<NoteFilters>) => {
        updateParams((p) => writeFiltersToUrl({ ...noteFilters, ...patch }, p))
        scrollToTop()
    }
    const setDate = (day: string | null) =>
        setFilters({ dateField: "created", datePreset: day ? "custom" : "any", customFrom: day ?? "", customTo: day ?? "" })
    const toggleBlockKind = (kind: string) =>
        setFilters({ blockKinds: blockKinds.includes(kind) ? blockKinds.filter((k) => k !== kind) : [...blockKinds, kind] })
    const setCreator = (id: string) => {
        updateParams((p) => id ? p.set("creator", id) : p.delete("creator"))
        scrollToTop()
    }
    const resetFilters = () => {
        updateParams((p) => {
            p.delete("tag")
            p.delete("creator")
            writeFiltersToUrl(DEFAULT_NOTE_FILTERS, p)
        })
        scrollToTop()
    }
    const setWorkspace = (id: string) => {
        updateParams((p) => {
            if (id) p.set("workspace", id)
            else p.delete("workspace")
            // Someone from the other workspaces may not be in this one.
            if (id) p.delete("creator")
        })
        scrollToTop()
    }
    useEffect(() => {
        const timer = setTimeout(() => {
            const q = search.trim()
            if (q !== query) updateParams((p) => q ? p.set("q", q) : p.delete("q"))
        }, 300)
        return () => clearTimeout(timer)
    }, [search, query, updateParams])

    const home = useQuery({ queryKey: ["home", workspaceId], queryFn: () => getHome(workspaceId), refetchOnMount: "always", placeholderData: keepPreviousData })
    const stats = useQuery({ queryKey: ["home-stats", HEATMAP_WEEKS, workspaceId], queryFn: () => getHomeStats(HEATMAP_WEEKS * 7, workspaceId), refetchOnMount: "always", placeholderData: keepPreviousData })

    // The creators to pick from: the members of the workspaces shown.
    const members = useQueries({
        queries: (workspaceId ? [workspaceId] : workspaces.map((w) => w.id)).map((id) => ({
            queryKey: ["workspaceMembers", id],
            queryFn: () => getWorkspaceMembers(id),
            enabled: filterOpen || creatorId !== "",
        })),
        combine: (all) => [...new Map(all.flatMap((r) => r.data ?? []).map((m) => [m.user_id, m])).values()],
    })

    const results = useInfiniteQuery({
        queryKey: ["home-search", workspaceId, query, creatorId, tags, filters],
        queryFn: ({ pageParam }) => searchHome({ workspaceId, query, creatorId, tags, filters, pageNumber: Number(pageParam), pageSize: SEARCH_PAGE_SIZE }),
        getNextPageParam: (last, all) => last.notes.length === SEARCH_PAGE_SIZE ? all.length + 1 : undefined,
        initialPageParam: 1,
        enabled: filtering && view === "list",
        placeholderData: keepPreviousData,
    })

    const loadMoreRef = useCallback((node: HTMLDivElement | null) => {
        observerRef.current?.disconnect()
        if (node && results.hasNextPage && !results.isFetchingNextPage && !results.isPlaceholderData) {
            observerRef.current = new IntersectionObserver(
                (entries) => { if (entries[0].isIntersecting) results.fetchNextPage() },
                { root: scrollRef.current, rootMargin: "200px", threshold: 0.1 }
            )
            observerRef.current.observe(node)
        }
    }, [results])

    const noteLink = (note: NoteData) => `/workspaces/${note.workspace_id}/notes/${note.id}`
    const listProps = { onCreatorClick: (note: NoteData) => setCreator(note.created_by_id ?? "") }

    if (home.data && home.data.workspaces.length === 0) {
        return <Navigate to="/workspace-setup" replace />
    }

    const searchNotes = results.data?.pages.flatMap((p) => p.notes) ?? []
    const pinned = home.data?.pinned ?? []
    // Pinned notes first, then the recently edited ones that are not pinned.
    const pinnedIds = new Set(pinned.map((n) => n.id))
    const pinnedAndRecentNotes = [
        ...pinned,
        ...(home.data?.recent ?? []).filter((n) => !pinnedIds.has(n.id)),
    ]

    const unselectedTags = (stats.data?.tags ?? []).filter(({ tag }) => !tags.some((s) => sameTag(s, tag)))

    // Where the switch is an icon, the picked workspace is named by a chip like the other filters.
    const workspaceChip = !isXl && workspace
    const creator = members.find((m) => m.user_id === creatorId)

    const filterPanel = {
        filters: noteFilters,
        onChange: setFilters,
        onReset: resetFilters,
        canReset,
        contentFilters: true,
        tags: <TagFilterInput tags={tags} onChange={setTags} suggestions={stats.data?.tags ?? []} />,
        creator: (
            <SelectField
                aria-label={t("common.creator")}
                value={creatorId || ALL_CREATORS}
                onChange={(v) => setCreator(v === ALL_CREATORS ? "" : v)}
                className="text-sm py-1.5"
                options={[
                    { value: ALL_CREATORS, label: t("common.allCreators") },
                    ...members.map((m) => ({ value: m.user_id, label: m.user_name })),
                ]}
            />
        ),
    }
    // Beside the notes list the panel takes the place of the stats; elsewhere it slides over the page.
    const filterColumn = filterOpen && isLg && view === "list"
    const filterOverlay = (
        <>
            <NoteFilterDrawer open={filterOpen && isLg && view !== "list"} onOpenChange={setFilterOpen} {...filterPanel} />
            <NoteFilterSheet open={filterOpen && !isLg} onOpenChange={setFilterOpen} {...filterPanel} />
        </>
    )

    const workspaceSwitch = (floating?: boolean) => workspaces.length > 1 && (
        <WorkspaceSwitch workspaces={workspaces} value={workspaceId} onChange={setWorkspace} floating={floating} />
    )

    const searchControls = (floating?: boolean) => (
        <div className="flex flex-wrap items-center gap-2">
            {isXl && workspaceSwitch(floating)}
            <NoteSearchInput value={search} onChange={setSearch} placeholder={workspace ? t("pages.home.searchWorkspace", { name: workspace.name }) : t("pages.home.searchPlaceholder")} floating={floating} className={cn("flex-1", floating ? "min-w-[8rem]" : "min-w-0")} />
            {!isXl && workspaceSwitch(floating)}
            <NoteViewSwitch value={view} onChange={setView} floating={floating} boxed />
            <NoteFilterButton activeCount={activeCount} pressed={filterOpen} onClick={() => setFilterOpen((o) => !o)} floating={floating} boxed />
            {(workspaceChip || activeCount > 0) && (
                <div className="basis-full min-w-0 flex flex-wrap items-center gap-1.5">
                    {workspaceChip && (
                        <FilterChip icon={Layers} label={workspaceChip.name} removeLabel={t("common.clear")} onRemove={() => setWorkspace("")} />
                    )}
                    {creator && (
                        <CreatorFilterChip
                            creator={{ id: creator.user_id, name: creator.user_name, avatarUrl: creator.user_avatar_url }}
                            onClear={() => setCreator("")}
                        />
                    )}
                    {tags.map((tag) => <TagChip key={tag} tag={tag} onRemove={() => toggleTag(tag)} />)}
                    <HomeFilterChips filters={noteFilters} onChange={setFilters} />
                </div>
            )}
        </div>
    )

    if (view === "map") {
        return (
            <div className="h-full">
                <NoteMapView
                    queryKey={["home-map", workspaceId, query, creatorId, tags, filters]}
                    fetchNotes={(bbox) => searchHome({ workspaceId, query, creatorId, tags, filters, bbox, pageNumber: 1, pageSize: VIEW_PAGE_SIZE })}
                    getLinkTo={noteLink}
                    listProps={listProps}
                    controls={searchControls(true)}
                    // As wide as the search row of the list view.
                    controlsClassName="sm:w-[568px]"
                />
                {filterOverlay}
            </div>
        )
    }

    const pinnedAndRecent = home.isError && !home.data ? (
        <LoadError onRetry={() => home.refetch()} />
    ) : (
        home.isLoading ? <NoteListSkeleton count={4} />
            : pinnedAndRecentNotes.length === 0 ? <Empty>{t("pages.home.noRecent")}</Empty>
            : (
                <div className={cn("transition-opacity", home.isPlaceholderData && "opacity-50")} aria-busy={home.isPlaceholderData}>
                    <NoteList notes={pinnedAndRecentNotes} getLinkTo={noteLink} {...listProps} showPinned />
                </div>
            )
    )

    const searchResults = (
        <Section icon={Layers} title={t("pages.home.searchResults")} className="pt-1">
            {results.isLoading ? (
                <NoteListSkeleton />
            ) : results.isError && !results.data ? (
                <LoadError onRetry={() => results.refetch()} />
            ) : searchNotes.length === 0 ? (
                <Empty>{t("pages.home.noSearchResults")}</Empty>
            ) : (
                <div className={`transition-opacity ${results.isPlaceholderData ? "opacity-50" : ""}`} aria-busy={results.isPlaceholderData}>
                    <NoteList notes={searchNotes} getLinkTo={noteLink} {...listProps} />
                    {results.isFetchNextPageError && !results.isFetchingNextPage
                        ? <LoadError onRetry={() => results.fetchNextPage()} />
                        : <div ref={loadMoreRef} className="h-px" />}
                    {results.isFetchingNextPage && <NoteListSkeleton count={3} />}
                </div>
            )}
        </Section>
    )

    return (
        <div ref={scrollRef} className="h-full overflow-auto bg-neutral-50 dark:bg-neutral-950">
            {/* Outside the calendar the notes column is as wide as a workspace's note list (600px). */}
            <div className={cn(
                "w-full mx-auto grid grid-cols-1 items-start",
                view === "calendar" ? "max-w-6xl" : "max-w-[calc(600px+20rem)] lg:grid-cols-[minmax(0,1fr)_20rem]",
            )}>
                <div className={cn("flex flex-col min-w-0 pt-4", view === "calendar" ? "pb-8" : "pb-6 lg:pb-8")}>
                    <div className="px-4 pb-2">{searchControls()}</div>
                    {view === "calendar" ? (
                        <div className="px-4">
                            <NoteCalendarView
                                queryKey={["home-calendar", workspaceId, query, creatorId, tags, filters]}
                                fetchNotes={async (range) => {
                                    const inRange = withinRange(range, filters)
                                    if (!inRange) return { notes: [], pending: 0 }
                                    return searchHome({ workspaceId, query, creatorId, tags, filters: inRange, pageNumber: 1, pageSize: VIEW_PAGE_SIZE })
                                }}
                                getLinkTo={noteLink}
                                listProps={listProps}
                            />
                        </div>
                    ) : (
                        <>
                            {/* In a single column the stats come after every note, so the tags move up here;
                                the selected ones are already chips under the search box. */}
                            {stats.isLoading ? (
                                <div className="lg:hidden px-4 pb-3 flex gap-1.5" aria-hidden>
                                    {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-7 w-16 rounded-full" />)}
                                </div>
                            ) : unselectedTags.length > 0 && (
                                <div className="lg:hidden pb-3">
                                    <TagShortcuts tags={unselectedTags} selected={tags} onToggle={toggleTag} row />
                                </div>
                            )}
                            {filtering ? searchResults : pinnedAndRecent}
                        </>
                    )}
                </div>
                {/* Beside the notes from `lg`, staying in view as they scroll; below them otherwise, in two columns from `sm`. */}
                {filterColumn && (
                    <div className="min-w-0 px-4 pt-4 pb-8 sticky top-0 max-h-svh overflow-y-auto hide-scrollbar">
                        <div className="rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 p-4">
                            <NoteFilterPanel {...filterPanel} onClose={() => setFilterOpen(false)} />
                        </div>
                    </div>
                )}
                {view !== "calendar" && !filterColumn && (
                    <div className="min-w-0 pb-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 items-start gap-y-5 lg:pt-4 lg:sticky lg:top-0 lg:max-h-svh lg:overflow-y-auto hide-scrollbar">
                        {/* The heading is as tall as the search box, so the first card lines up with the first note. */}
                        <Section icon={Activity} title={t("pages.home.activity")} headerClassName="lg:h-[42px]">
                            <Card>
                                {stats.data ? <ActivityHeatmap activity={stats.data.activity} selectedDay={date || null} onSelectDay={setDate} />
                                    : stats.isError ? <LoadError onRetry={() => stats.refetch()} />
                                    : <div className="h-[178px] animate-pulse rounded bg-neutral-100 dark:bg-neutral-800" />}
                            </Card>
                        </Section>
                        {stats.data && (
                            <>
                                <Section icon={Hash} title={t("pages.home.tags")} className="hidden lg:flex">
                                    {stats.data.tags.length === 0 ? <Empty>{t("pages.home.noTags")}</Empty>
                                        : <TagShortcuts tags={stats.data.tags} selected={tags} onToggle={toggleTag} />}
                                </Section>
                                <div className="min-w-0 flex flex-col gap-5">
                                    <Section icon={BarChart3} title={t("pages.home.blocks")}>
                                        <Card><BlockKindBars blocks={stats.data.blocks} selected={blockKinds} onToggle={toggleBlockKind} /></Card>
                                    </Section>
                                    <Section icon={ListTodo} title={t("pages.home.tasks")}>
                                        <Card><TaskMeter tasks={stats.data.tasks} /></Card>
                                    </Section>
                                </div>
                            </>
                        )}
                    </div>
                )}
            </div>
            {filterOverlay}
        </div>
    )
}

export default HomePage
