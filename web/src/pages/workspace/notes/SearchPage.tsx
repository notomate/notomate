import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useLocation, useNavigationType, useSearchParams } from "react-router-dom"
import { keepPreviousData, useInfiniteQuery, useQuery } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { Archive } from "lucide-react"
import { getSearchTags, searchNotes } from "@/api/search"
import type { NoteData } from "@/api/note"
import { getHomeStats } from "@/api/home"
import { getWorkspaceMembers } from "@/api/workspace"
import useCurrentWorkspaceId from "@/hooks/use-currentworkspace-id"
import useDocumentTitle from "@/hooks/use-document-title"
import useMediaQuery from "@/hooks/use-media-query"
import useScrollRestore from "@/hooks/use-scroll-restore"
import { useWorkspaceStore } from "@/stores/workspace"
import LoadError from "@/components/loaderror/LoadError"
import NoteList from "@/components/notecard/NoteList"
import NoteListSkeleton from "@/components/notecard/NoteListSkeleton"
import CreatorFilterChip from "@/components/notecard/CreatorFilterChip"
import { SelectField } from "@/components/ui/select-field"
import NoteFilterChips from "@/components/notefilter/NoteFilterChips"
import { NoteFilterOverlay } from "@/components/notefilter/NoteFilterPanel"
import { FilteredNoteListLayout } from "@/components/notefilter/FilteredNoteListLayout"
import FilterChip, { TagChip } from "@/components/notefilter/FilterChip"
import TagFilterInput from "@/components/notefilter/TagFilterInput"
import { readFiltersFromUrl, useNoteFilters, withinRange, writeFiltersToUrl, type NoteFilters } from "@/components/notefilter/note-filters"
import WorkspaceNav from "@/components/workspaceheader/WorkspaceNav"
import NoteCalendarView from "@/components/noteviews/NoteCalendarView"
import NoteMapView from "@/components/noteviews/NoteMapView"
import NoteSearchControls from "@/components/noteviews/NoteSearchControls"
import NoteStats from "@/components/homestats/NoteStats"
import { HEATMAP_WEEKS } from "@/components/homestats/ActivityHeatmap"
import { VIEW_PAGE_SIZE, parseNoteView, type NoteView } from "@/components/noteviews/note-views"

const PAGE_SIZE = 30
/** SelectField value for "no creator filter"; Radix reserves "". */
const ALL_CREATORS = "__all__"

/**
 * Workspace home: links to the workspace pages and a pinned filter, then note search
 * as a list, calendar or map, like Explore. The view, search and filters are kept
 * in the URL, so going back from a note returns to the same list.
 */
/** Marks the history entry of a view switch made on the page itself. */
const IN_PAGE_VIEW_SWITCH = "inPageViewSwitch"

const WorkspaceNotes = () => {
    const { t } = useTranslation()
    const currentWorkspaceId = useCurrentWorkspaceId()
    const [searchParams, setSearchParams] = useSearchParams()
    const [query, setQuery] = useState(() => searchParams.get("q") ?? "")
    const [debouncedQuery, setDebouncedQuery] = useState(() => query.trim())
    const [creatorId, setCreatorId] = useState(() => searchParams.get("creator") ?? "")
    const [tags, setTags] = useState<string[]>(() => searchParams.getAll("tag"))
    const [pinnedOnly, setPinnedOnly] = useState(() => searchParams.has("pinned"))
    const [archived, setArchived] = useState(() => searchParams.has("archived"))
    const { filters, params, update, reset, activeCount, sortChanged } = useNoteFilters(() => readFiltersFromUrl(searchParams))
    const [view, setView] = useState<NoteView>(() => parseNoteView(searchParams.get("view")))
    const [filterOpen, setFilterOpen] = useState(false)
    // Where the stats have their column beside the notes.
    const isXl = useMediaQuery("(min-width: 1280px)")
    const observerRef = useRef<IntersectionObserver | null>(null)
    const scrollRef = useRef<HTMLDivElement | null>(null)

    const { getWorkspaceById } = useWorkspaceStore()
    const workspaceName = getWorkspaceById(currentWorkspaceId)?.name
    useDocumentTitle(workspaceName)

    const url = useMemo(() => {
        const next = new URLSearchParams()
        if (view !== "list") next.set("view", view)
        if (debouncedQuery) next.set("q", debouncedQuery)
        if (creatorId) next.set("creator", creatorId)
        tags.forEach((tag) => next.append("tag", tag))
        if (pinnedOnly) next.set("pinned", "1")
        if (archived) next.set("archived", "1")
        writeFiltersToUrl(filters, next)
        return next.toString()
    }, [view, debouncedQuery, creatorId, tags, pinnedOnly, archived, filters])

    // Only when the state changes: SearchPage remounts this on outside navigation.
    // A view switch adds a history entry, so Back returns to the previous view;
    // its state tells SearchPage not to remount. Other changes replace the entry.
    const writtenUrl = useRef(searchParams.toString())
    useEffect(() => {
        if (url === writtenUrl.current) return
        const viewChanged = parseNoteView(new URLSearchParams(writtenUrl.current).get("view")) !== view
        writtenUrl.current = url
        setSearchParams(url, viewChanged ? { state: { [IN_PAGE_VIEW_SWITCH]: true } } : { replace: true })
    }, [url, view, setSearchParams])

    useEffect(() => {
        const handler = setTimeout(() => setDebouncedQuery(query.trim()), 300)
        return () => clearTimeout(handler)
    }, [query])

    const { data: members = [] } = useQuery({
        queryKey: ["workspaceMembers", currentWorkspaceId],
        queryFn: () => getWorkspaceMembers(currentWorkspaceId),
        enabled: !!currentWorkspaceId,
    })

    // Suggestions for the tag filter; the datalist narrows them as you type.
    const { data: tagSuggestions = [] } = useQuery({
        queryKey: ["search-tags", currentWorkspaceId],
        queryFn: () => getSearchTags(currentWorkspaceId),
        enabled: !!currentWorkspaceId,
        staleTime: 60_000,
    })

    // The same stats as the home page, of this workspace's notes.
    const stats = useQuery({
        queryKey: ["home-stats", HEATMAP_WEEKS, currentWorkspaceId],
        queryFn: () => getHomeStats(HEATMAP_WEEKS * 7, currentWorkspaceId),
        enabled: !!currentWorkspaceId && view === "list" && isXl,
        refetchOnMount: "always",
    })

    const scrollToTop = () => scrollRef.current?.scrollTo({ top: 0 })
    const removeTag = (tag: string) => setTags(tags.filter((t) => t !== tag))
    const toggleTag = (tag: string) => {
        const same = (s: string) => s.toLowerCase() === tag.toLowerCase()
        setTags(tags.some(same) ? tags.filter((s) => !same(s)) : [...tags, tag])
        scrollToTop()
    }
    const setFilters = (patch: Partial<NoteFilters>) => { update(patch); scrollToTop() }

    const { data, isLoading, isError, refetch, isPlaceholderData, fetchNextPage, hasNextPage, isFetchingNextPage, isFetchNextPageError } = useInfiniteQuery({
        queryKey: ["notes-search", currentWorkspaceId, debouncedQuery, creatorId, tags, pinnedOnly, archived, params],
        queryFn: async ({ pageParam = 1 }: { pageParam?: unknown }) =>
            await searchNotes(currentWorkspaceId, {
                query: debouncedQuery,
                tags,
                creatorId,
                pinned: pinnedOnly,
                archived,
                filters: params,
                pageNumber: Number(pageParam),
                pageSize: PAGE_SIZE,
            }),
        enabled: !!currentWorkspaceId && view === "list",
        getNextPageParam: (lastPage, allPages) =>
            lastPage.notes.length === PAGE_SIZE ? allPages.length + 1 : undefined,
        refetchOnWindowFocus: false,
        staleTime: 0,
        initialPageParam: 1,
        placeholderData: keepPreviousData,
    })

    const notes = data?.pages.flatMap((p) => p.notes) || []
    useScrollRestore(scrollRef, view === "list" && notes.length > 0)

    const loadMoreRef = useCallback((node: HTMLDivElement | null) => {
        if (observerRef.current) observerRef.current.disconnect()
        if (node && hasNextPage && !isFetchingNextPage && !isPlaceholderData) {
            observerRef.current = new IntersectionObserver(
                (entries) => { if (entries[0].isIntersecting) fetchNextPage() },
                { root: scrollRef.current, rootMargin: "100px", threshold: 0.1 }
            )
            observerRef.current.observe(node)
        }
    }, [hasNextPage, isFetchingNextPage, isPlaceholderData, fetchNextPage])

    const selectedMember = members.find((m) => m.user_id === creatorId)
    const totalActive = activeCount + (creatorId ? 1 : 0) + tags.length + (archived ? 1 : 0)
    const hasFilters = totalActive > 0 || sortChanged || pinnedOnly
    const chips = totalActive > 0 && (
        <>
            {archived && <FilterChip icon={Archive} label={t("common.archived")} removeLabel={t("common.clear")} onRemove={() => setArchived(false)} />}
            {selectedMember && (
                <CreatorFilterChip
                    creator={{ id: selectedMember.user_id, name: selectedMember.user_name, avatarUrl: selectedMember.user_avatar_url }}
                    onClear={() => setCreatorId("")}
                />
            )}
            {tags.map((tag) => <TagChip key={tag} tag={tag} onRemove={() => removeTag(tag)} />)}
            <NoteFilterChips filters={filters} onChange={setFilters} />
        </>
    )

    const linkTo = (note: NoteData) => `/workspaces/${currentWorkspaceId}/notes/${note.id}`
    const viewListProps = {
        workspaceId: currentWorkspaceId,
        showActions: true,
        onCreatorClick: (note: NoteData) => setCreatorId(note.created_by_id!),
    }

    const filterPanel = {
        filters,
        onChange: update,
        onReset: () => { reset(); setCreatorId(""); setTags([]); setPinnedOnly(false); setArchived(false) },
        canReset: hasFilters,
        contentFilters: true,
        archived,
        onArchivedChange: setArchived,
        tags: <TagFilterInput tags={tags} onChange={setTags} suggestions={tagSuggestions} />,
        creator: (
            <SelectField
                aria-label={t("common.creator")}
                value={creatorId || ALL_CREATORS}
                onChange={(v) => setCreatorId(v === ALL_CREATORS ? "" : v)}
                className="text-sm py-1.5"
                options={[
                    { value: ALL_CREATORS, label: t("common.allCreators") },
                    ...members.map((m) => ({ value: m.user_id, label: m.user_name })),
                ]}
            />
        ),
    }
    const filterOverlay = <NoteFilterOverlay open={filterOpen} onOpenChange={setFilterOpen} {...filterPanel} />

    const searchControls = (floating?: boolean) => (
        <NoteSearchControls
            search={query}
            onSearchChange={setQuery}
            placeholder={workspaceName ? t("pages.home.searchWorkspace", { name: workspaceName }) : t("placeholder.search")}
            view={view}
            onViewChange={setView}
            filter={{ activeCount: totalActive, open: filterOpen, onOpenChange: setFilterOpen }}
            chips={chips}
            floating={floating}
        />
    )

    if (view === "calendar") {
        return (
            <div className="h-full overflow-auto bg-neutral-50 dark:bg-neutral-950">
                <div className="w-full max-w-6xl mx-auto px-4 pt-4 pb-8">
                    <div className="pb-2">{searchControls()}</div>
                    <NoteCalendarView
                        queryKey={["notes-calendar", currentWorkspaceId, debouncedQuery, creatorId, tags, archived, params]}
                        fetchNotes={async (range) => {
                            const inRange = withinRange(range, params)
                            if (!inRange) return { notes: [], pending: 0 }
                            return searchNotes(currentWorkspaceId, { query: debouncedQuery, creatorId, tags, archived, filters: inRange, pageNumber: 1, pageSize: VIEW_PAGE_SIZE })
                        }}
                        enabled={!!currentWorkspaceId}
                        getLinkTo={linkTo}
                        listProps={viewListProps}
                    />
                </div>
                {filterOverlay}
            </div>
        )
    }

    if (view === "map") {
        return (
            <div className="h-full">
                <NoteMapView
                    queryKey={["notes-map", currentWorkspaceId, debouncedQuery, creatorId, tags, archived, params]}
                    fetchNotes={(bbox) => searchNotes(currentWorkspaceId, { query: debouncedQuery, creatorId, tags, archived, filters: params, bbox, pageNumber: 1, pageSize: VIEW_PAGE_SIZE })}
                    enabled={!!currentWorkspaceId}
                    getLinkTo={linkTo}
                    listProps={viewListProps}
                    controls={searchControls(true)}
                />
                {filterOverlay}
            </div>
        )
    }

    return (
        <FilteredNoteListLayout
            scrollRef={scrollRef}
            nav={
                <WorkspaceNav
                    workspaceId={currentWorkspaceId}
                    pinned={{ active: pinnedOnly, onChange: (v) => { setPinnedOnly(v); scrollToTop() } }}
                />
            }
            controls={searchControls()}
            panel={filterPanel}
            filterOpen={filterOpen}
            onFilterOpenChange={setFilterOpen}
            side={<NoteStats stats={stats} tags={tags} onToggleTag={toggleTag} filters={filters} onFiltersChange={setFilters} />}
        >
            {isLoading ? (
                <NoteListSkeleton />
            ) : isError && !data ? (
                <LoadError onRetry={() => refetch()} />
            ) : notes.length === 0 ? (
                <div className="text-center text-muted-foreground py-16 text-sm">
                    {debouncedQuery || hasFilters ? t("common.noResults") : t("messages.noMoreNotes")}
                </div>
            ) : (
                <div className={`transition-opacity ${isPlaceholderData ? "opacity-50" : ""}`} aria-busy={isPlaceholderData}>
                    <NoteList
                        notes={notes}
                        getLinkTo={(note) => `/workspaces/${currentWorkspaceId}/notes/${note.id}`}
                        workspaceId={currentWorkspaceId}
                        showActions
                        showPinned
                        onCreatorClick={(note) => {
                            setCreatorId(note.created_by_id!)
                            scrollToTop()
                        }}
                    />
                    {isFetchNextPageError && !isFetchingNextPage
                        ? <LoadError onRetry={() => fetchNextPage()} />
                        : <div ref={loadMoreRef} className="h-2" />}
                    {isFetchingNextPage && <NoteListSkeleton count={3} />}
                </div>
            )}
        </FilteredNoteListLayout>
    )
}

/**
 * Starts over from the URL on every navigation to this page (another workspace, a
 * link, back or forward). WorkspaceNotes' own URL updates don't: they replace the
 * entry, or push one marked as an in-page view switch.
 */
const SearchPage = () => {
    const workspaceId = useCurrentWorkspaceId()
    const { key, state } = useLocation()
    const navigationType = useNavigationType()
    const [seenKey, setSeenKey] = useState(key)
    const [mountKey, setMountKey] = useState(key)
    if (key !== seenKey) {
        setSeenKey(key)
        const ownUpdate = navigationType === "REPLACE" ||
            (navigationType === "PUSH" && (state as Record<string, unknown> | null)?.[IN_PAGE_VIEW_SWITCH] === true)
        if (!ownUpdate) setMountKey(key)
    }
    return <WorkspaceNotes key={`${workspaceId}:${mountKey}`} />
}

export default SearchPage
