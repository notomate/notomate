import { ReactNode, useCallback, useEffect, useRef, useState } from "react"
import { Navigate, useSearchParams } from "react-router-dom"
import { keepPreviousData, useInfiniteQuery, useQueries, useQuery } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { BookmarkPlus, Layers, Pin } from "lucide-react"
import { getHome, getHomeStats } from "@/api/home"
import { searchHome } from "@/api/search"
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
import NoteSearchControls from "@/components/noteviews/NoteSearchControls"
import NoteStats from "@/components/homestats/NoteStats"
import { HEATMAP_WEEKS } from "@/components/homestats/ActivityHeatmap"
import FilterChip, { TagChip } from "@/components/notefilter/FilterChip"
import { FilteredNoteListLayout } from "@/components/notefilter/FilteredNoteListLayout"
import NoteFilterChips from "@/components/notefilter/NoteFilterChips"
import { NoteFilterOverlay } from "@/components/notefilter/NoteFilterPanel"
import TagFilterInput from "@/components/notefilter/TagFilterInput"
import { DEFAULT_NOTE_FILTERS, countActiveFilters, readFiltersFromUrl, toFilterParams, withinRange, writeFiltersToUrl, type NoteFilters } from "@/components/notefilter/note-filters"
import NoteCalendarView from "@/components/noteviews/NoteCalendarView"
import NoteMapView from "@/components/noteviews/NoteMapView"
import HomeNav from "./HomeNav"
import { CustomizeViewsDialog, SaveViewDialog } from "./HomeViewDialogs"
import { applyFilters, captureFilters, isApplied } from "./home-views"
import { useHomeViews } from "./use-home-views"
import { useCurrentUserStore } from "@/stores/current-user"
import WorkspaceSwitch from "./WorkspaceSwitch"
import { useWorkspaceStore } from "@/stores/workspace"
import { VIEW_PAGE_SIZE, parseNoteView, type NoteView } from "@/components/noteviews/note-views"

const SEARCH_PAGE_SIZE = 20
/** SelectField value for "no creator filter"; Radix reserves "". */
const ALL_CREATORS = "__all__"

const Empty = ({ children }: { children: ReactNode }) => (
    <p className="px-4 py-6 text-center text-sm text-muted-foreground">{children}</p>
)

const sameTag = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()

/**
 * The home page: recent and pinned notes of every workspace the user belongs
 * to, or of a picked one, and a search across them by keyword and by a
 * workspace's filters.
 */
const HomePage = () => {
    const { t } = useTranslation()
    const isLg = useIsLg()
    const { user } = useCurrentUserStore()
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
    const now = new Date()
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`
    // Upcoming events: the nearest first, unless the panel picks another order.
    const byEvent = noteFilters.eventFrom === today && noteFilters.sort === DEFAULT_NOTE_FILTERS.sort && noteFilters.order === DEFAULT_NOTE_FILTERS.order
    const listFilters = { ...filters, ...(byEvent && { sort: "event_date", order: "asc" }) }
    const { sort, order } = noteFilters
    const pinnedOnly = searchParams.has("pinned")
    const activeCount = countActiveFilters(noteFilters) + tags.length + (creatorId ? 1 : 0) + (pinnedOnly ? 1 : 0)
    const canReset = activeCount > 0 || sort !== DEFAULT_NOTE_FILTERS.sort || order !== DEFAULT_NOTE_FILTERS.order
    const filtering = query !== "" || canReset

    // The left column's entries are sets of these filters; the overview has none.
    const { views, save: saveViews } = useHomeViews(user?.id ?? "")
    const activeView = ["", ...(views ?? []).map((v) => v.filters)].find((f) => isApplied(f, searchParams, today))
    const [dialog, setDialog] = useState<"save" | "customize" | null>(null)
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
    const selectView = (f: string) => {
        updateParams((p) => applyFilters(f, p, today))
        scrollToTop()
    }
    const setCreator = (id: string) => {
        updateParams((p) => id ? p.set("creator", id) : p.delete("creator"))
        scrollToTop()
    }
    const setPinnedOnly = (on: boolean) => {
        updateParams((p) => on ? p.set("pinned", "1") : p.delete("pinned"))
        scrollToTop()
    }
    const resetFilters = () => {
        updateParams((p) => {
            p.delete("tag")
            p.delete("creator")
            p.delete("pinned")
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
        queryKey: ["home-search", workspaceId, query, creatorId, tags, pinnedOnly, listFilters],
        queryFn: ({ pageParam }) => searchHome({ workspaceId, query, creatorId, tags, pinned: pinnedOnly, filters: listFilters, pageNumber: Number(pageParam), pageSize: SEARCH_PAGE_SIZE }),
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
    const listProps = { showActions: true, onCreatorClick: (note: NoteData) => setCreator(note.created_by_id ?? "") }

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

    // The list has the workspaces in its left column; the calendar and map switch them in the search row,
    // where a chip names the picked one when the switch is only an icon.
    const inlineSwitch = (view !== "list" || !isLg) && workspaces.length > 1
    const workspaceChip = inlineSwitch && !isXl && workspace
    // The highlighted view says what its filters are, where the column shows.
    const unsaved = activeView === undefined
    const showChips = canReset && (unsaved || view !== "list")
    const creator = members.find((m) => m.user_id === creatorId)

    const filterPanel = {
        filters: noteFilters,
        onChange: setFilters,
        onReset: resetFilters,
        canReset,
        contentFilters: true,
        pinned: pinnedOnly,
        onPinnedChange: setPinnedOnly,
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
    const dialogs = (
        <>
            {views && dialog === "save" && <SaveViewDialog filters={captureFilters(searchParams, today)} views={views} onSave={saveViews} onClose={() => setDialog(null)} />}
            {views && dialog === "customize" && <CustomizeViewsDialog views={views} onSave={saveViews} onClose={() => setDialog(null)} />}
        </>
    )
    const filterOverlay = <NoteFilterOverlay open={filterOpen} onOpenChange={setFilterOpen} {...filterPanel} />

    const searchControls = (floating?: boolean) => (
        <NoteSearchControls
            search={search}
            onSearchChange={setSearch}
            placeholder={workspace ? t("pages.home.searchWorkspace", { name: workspace.name }) : t("pages.home.searchPlaceholder")}
            view={view}
            onViewChange={setView}
            filter={{ activeCount, open: filterOpen, onOpenChange: setFilterOpen }}
            workspaceSwitch={inlineSwitch && (
                <WorkspaceSwitch workspaces={workspaces} value={workspaceId} onChange={setWorkspace} floating={floating} />
            )}
            chips={(workspaceChip || showChips) && (
                <>
                    {workspaceChip && (
                        <FilterChip icon={Layers} label={workspaceChip.name} removeLabel={t("common.clear")} onRemove={() => setWorkspace("")} />
                    )}
                    {showChips && pinnedOnly && (
                        <FilterChip icon={Pin} label={t("common.pinned")} removeLabel={t("common.clear")} onRemove={() => setPinnedOnly(false)} />
                    )}
                    {showChips && creator && (
                        <CreatorFilterChip
                            creator={{ id: creator.user_id, name: creator.user_name, avatarUrl: creator.user_avatar_url }}
                            onClear={() => setCreator("")}
                        />
                    )}
                    {tags.map((tag) => <TagChip key={tag} tag={tag} onRemove={() => toggleTag(tag)} />)}
                    {showChips && <NoteFilterChips filters={noteFilters} onChange={setFilters} />}
                    {views && unsaved && (
                        <button type="button" onClick={() => setDialog("save")} className="inline-flex items-center gap-1 max-w-full px-2 py-1 rounded-full text-xs font-medium text-primary hover:bg-neutral-200/60 dark:hover:bg-neutral-800">
                            <BookmarkPlus size={12} className="shrink-0" />
                            <span className="truncate">{t("pages.home.saveView")}</span>
                        </button>
                    )}
                </>
            )}
            floating={floating}
        />
    )

    if (view === "map") {
        return (
            <div className="h-full">
                <NoteMapView
                    queryKey={["home-map", workspaceId, query, creatorId, tags, pinnedOnly, filters]}
                    fetchNotes={(bbox) => searchHome({ workspaceId, query, creatorId, tags, pinned: pinnedOnly, filters, bbox, pageNumber: 1, pageSize: VIEW_PAGE_SIZE })}
                    getLinkTo={noteLink}
                    listProps={listProps}
                    controls={searchControls(true)}
                />
                {filterOverlay}
                {dialogs}
            </div>
        )
    }

    if (view === "calendar") {
        return (
            <div ref={scrollRef} className="h-full overflow-auto bg-neutral-50 dark:bg-neutral-950">
                <div className="w-full max-w-6xl mx-auto px-4 pt-4 pb-8">
                    <div className="pb-2">{searchControls()}</div>
                    <NoteCalendarView
                        queryKey={["home-calendar", workspaceId, query, creatorId, tags, pinnedOnly, filters]}
                        fetchNotes={async (range) => {
                            const inRange = withinRange(range, filters)
                            if (!inRange) return { notes: [], pending: 0 }
                            return searchHome({ workspaceId, query, creatorId, tags, pinned: pinnedOnly, filters: inRange, pageNumber: 1, pageSize: VIEW_PAGE_SIZE })
                        }}
                        getLinkTo={noteLink}
                        listProps={listProps}
                    />
                </div>
                {filterOverlay}
                {dialogs}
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

    const searchResults = results.isLoading ? (
        <NoteListSkeleton />
    ) : results.isError && !results.data ? (
        <LoadError onRetry={() => results.refetch()} />
    ) : searchNotes.length === 0 ? (
        <Empty>{t("pages.home.noSearchResults")}</Empty>
    ) : (
        <div className={`transition-opacity ${results.isPlaceholderData ? "opacity-50" : ""}`} aria-busy={results.isPlaceholderData}>
            <NoteList notes={searchNotes} getLinkTo={noteLink} {...listProps} showPinned />
            {results.isFetchNextPageError && !results.isFetchingNextPage
                ? <LoadError onRetry={() => results.fetchNextPage()} />
                : <div ref={loadMoreRef} className="h-px" />}
            {results.isFetchingNextPage && <NoteListSkeleton count={3} />}
        </div>
    )

    return (
        <FilteredNoteListLayout
            scrollRef={scrollRef}
            nav={<HomeNav workspaces={workspaces} workspaceId={workspaceId} onWorkspaceChange={setWorkspace} views={views ?? []} active={activeView} onSelect={selectView} onCustomize={views && (() => setDialog("customize"))} />}
            controls={searchControls()}
            panel={filterPanel}
            filterOpen={filterOpen}
            onFilterOpenChange={setFilterOpen}
            side={<NoteStats stats={stats} tags={tags} onToggleTag={toggleTag} filters={noteFilters} onFiltersChange={setFilters} />}
        >
            {filtering ? searchResults : pinnedAndRecent}
            {dialogs}
        </FilteredNoteListLayout>
    )
}

export default HomePage
