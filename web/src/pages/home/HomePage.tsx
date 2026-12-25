import { ReactNode, useCallback, useEffect, useRef, useState } from "react"
import { Navigate, useSearchParams } from "react-router-dom"
import { keepPreviousData, useInfiniteQuery, useQuery } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { Activity, BarChart3, Clock, Hash, Layers, ListTodo } from "lucide-react"
import { getHome, getHomeStats } from "@/api/home"
import { searchHome, type TagCount } from "@/api/search"
import type { NoteData } from "@/api/note"
import { cn } from "@/lib/utils"
import useDocumentTitle from "@/hooks/use-document-title"
import LoadError from "@/components/loaderror/LoadError"
import NoteList from "@/components/notecard/NoteList"
import NoteListSkeleton from "@/components/notecard/NoteListSkeleton"
import NoteSearchInput from "@/components/noteviews/NoteSearchInput"
import ActivityHeatmap, { HEATMAP_WEEKS } from "@/components/homestats/ActivityHeatmap"
import FilterChip, { TagChip } from "@/components/notefilter/FilterChip"
import { BLOCK_KINDS, readFiltersFromUrl, toFilterParams } from "@/components/notefilter/note-filters"
import { BlockKindBars, TaskMeter } from "@/components/homestats/BlockStats"
import NoteCalendarView from "@/components/noteviews/NoteCalendarView"
import NoteMapView from "@/components/noteviews/NoteMapView"
import NoteViewSwitch from "@/components/noteviews/NoteViewSwitch"
import { VIEW_PAGE_SIZE, parseNoteView, type NoteView } from "@/components/noteviews/note-views"

const SEARCH_PAGE_SIZE = 20

const Section = ({ icon: Icon, title, action, children }: { icon: typeof Clock, title: string, action?: ReactNode, children: ReactNode }) => (
    <section className="flex flex-col gap-2">
        <div className="px-4 flex items-center gap-2 text-gray-700 dark:text-gray-200">
            <Icon size={16} className="shrink-0 text-muted-foreground" />
            <h2 className="text-sm font-semibold leading-normal truncate">{title}</h2>
            {action && <div className="ms-auto shrink-0">{action}</div>}
        </div>
        {children}
    </section>
)

const Card = ({ children }: { children: ReactNode }) => (
    <div className="mx-4 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-3">
        {children}
    </div>
)

const Empty = ({ children }: { children: ReactNode }) => (
    <p className="px-4 py-6 text-center text-sm text-muted-foreground">{children}</p>
)

const sameTag = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()

/** The most used tags, as shortcuts that filter the notes. */
const TagShortcuts = ({ tags, selected, onToggle }: { tags: TagCount[], selected: string[], onToggle: (tag: string) => void }) => (
    <div className="px-4 flex flex-wrap gap-1.5">
        {tags.map(({ tag, count }) => {
            const active = selected.some((s) => sameTag(s, tag))
            return (
                <button
                    key={tag}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onToggle(tag)}
                    className={cn(
                        "inline-flex items-center gap-1 max-w-full px-2 py-1 rounded-full text-xs transition-colors",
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
 * to, and a search across all of them by keyword, tag,
 * day or kind of block.
 */
const HomePage = () => {
    const { t, i18n } = useTranslation()
    useDocumentTitle(t("menu.home"))
    const scrollRef = useRef<HTMLDivElement | null>(null)
    const observerRef = useRef<IntersectionObserver | null>(null)

    // The keywords live in the URL so going back to the page keeps the search.
    const [searchParams, setSearchParams] = useSearchParams()
    const [search, setSearch] = useState(searchParams.get("q") ?? "")
    const query = searchParams.get("q")?.trim() ?? ""
    // The view lives in the URL too (?view=calendar|map), like a workspace's notes.
    const view = parseNoteView(searchParams.get("view"))
    // So do the filters: ?tag=a&tag=b, all required; ?date=YYYY-MM-DD, the day created;
    // and ?blocks=image,todo, at least one of them, as in a workspace's filters.
    const tags = searchParams.getAll("tag")
    const noteFilters = readFiltersFromUrl(new URLSearchParams({
        customFrom: searchParams.get("date") ?? "",
        blockKinds: searchParams.get("blocks") ?? "",
    }))
    const { customFrom: date, blockKinds } = noteFilters
    const filters = toFilterParams({ ...noteFilters, datePreset: date ? "custom" : "any", customTo: date })
    const filtering = query !== "" || tags.length > 0 || date !== "" || blockKinds.length > 0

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
    const toggleTag = (tag: string) => {
        const next = tags.some((s) => sameTag(s, tag)) ? tags.filter((s) => !sameTag(s, tag)) : [...tags, tag]
        updateParams((p) => {
            p.delete("tag")
            next.forEach((s) => p.append("tag", s))
        })
        scrollRef.current?.scrollTo({ top: 0 })
    }
    const setDate = (day: string | null) => {
        updateParams((p) => day ? p.set("date", day) : p.delete("date"))
        scrollRef.current?.scrollTo({ top: 0 })
    }
    const toggleBlockKind = (kind: string) => {
        const next = blockKinds.includes(kind) ? blockKinds.filter((k) => k !== kind) : [...blockKinds, kind]
        updateParams((p) => next.length ? p.set("blocks", next.join(",")) : p.delete("blocks"))
        scrollRef.current?.scrollTo({ top: 0 })
    }
    useEffect(() => {
        const timer = setTimeout(() => {
            const q = search.trim()
            if (q !== query) updateParams((p) => q ? p.set("q", q) : p.delete("q"))
        }, 300)
        return () => clearTimeout(timer)
    }, [search, query, updateParams])

    const home = useQuery({ queryKey: ["home"], queryFn: getHome, refetchOnMount: "always" })
    const stats = useQuery({ queryKey: ["home-stats", HEATMAP_WEEKS], queryFn: () => getHomeStats(HEATMAP_WEEKS * 7), refetchOnMount: "always" })

    const results = useInfiniteQuery({
        queryKey: ["home-search", query, tags, date, blockKinds],
        queryFn: ({ pageParam }) => searchHome({ query, tags, filters, pageNumber: Number(pageParam), pageSize: SEARCH_PAGE_SIZE }),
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
    const listProps = { getLinkTo: noteLink }

    if (home.data && home.data.workspaces.length === 0) {
        return <Navigate to="/workspace-setup" replace />
    }

    const searchNotes = results.data?.pages.flatMap((p) => p.notes) ?? []
    const pending = results.data?.pages[0]?.pending ?? 0
    const pinned = home.data?.pinned ?? []
    // Pinned notes first, then the recently edited ones that are not pinned.
    const pinnedIds = new Set(pinned.map((n) => n.id))
    const pinnedAndRecentNotes = [
        ...pinned,
        ...(home.data?.recent ?? []).filter((n) => !pinnedIds.has(n.id)),
    ]

    const searchControls = (floating?: boolean) => (
        <div className="flex flex-wrap items-center gap-2">
            <NoteSearchInput value={search} onChange={setSearch} placeholder={t("pages.home.searchPlaceholder")} floating={floating} plain={!floating} className="flex-1 min-w-0" />
            <NoteViewSwitch value={view} onChange={setView} floating={floating} />
            {(tags.length > 0 || date || blockKinds.length > 0) && (
                <div className={cn("basis-full min-w-0 flex flex-wrap items-center gap-1.5", view === "list" && "px-2")}>
                    {date && (
                        <FilterChip
                            label={new Intl.DateTimeFormat(i18n.language, { dateStyle: "medium" }).format(new Date(`${date}T00:00`))}
                            removeLabel={t("common.clear")}
                            onRemove={() => setDate(null)}
                        />
                    )}
                    {tags.map((tag) => <TagChip key={tag} tag={tag} onRemove={() => toggleTag(tag)} />)}
                    {BLOCK_KINDS.filter((k) => blockKinds.includes(k.id)).map(({ id, icon }) => (
                        <FilterChip key={id} icon={icon} label={t(`noteFilter.block.${id}`)} removeLabel={t("common.clear")} onRemove={() => toggleBlockKind(id)} />
                    ))}
                </div>
            )}
        </div>
    )

    if (view === "map") {
        return (
            <div className="h-full">
                <NoteMapView
                    queryKey={["home-map", query, tags, date, blockKinds]}
                    fetchNotes={(bbox) => searchHome({ query, tags, filters, bbox, pageNumber: 1, pageSize: VIEW_PAGE_SIZE })}
                    getLinkTo={noteLink}
                    controls={searchControls(true)}
                />
            </div>
        )
    }

    const pinnedAndRecent = home.isError && !home.data ? (
        <LoadError onRetry={() => home.refetch()} />
    ) : (
        home.isLoading ? <NoteListSkeleton count={4} />
            : pinnedAndRecentNotes.length === 0 ? <Empty>{t("pages.home.noRecent")}</Empty>
            : <NoteList notes={pinnedAndRecentNotes} {...listProps} showPinned />
    )

    const searchResults = (
        <Section icon={Layers} title={t("pages.home.searchResults")}>
            {pending > 0 && <p className="px-4 text-xs text-muted-foreground">{t("common.indexingNotice", { count: pending })}</p>}
            {results.isLoading ? (
                <NoteListSkeleton />
            ) : results.isError && !results.data ? (
                <LoadError onRetry={() => results.refetch()} />
            ) : searchNotes.length === 0 ? (
                <Empty>{t("pages.home.noSearchResults")}</Empty>
            ) : (
                <div className={`transition-opacity ${results.isPlaceholderData ? "opacity-50" : ""}`} aria-busy={results.isPlaceholderData}>
                    <NoteList notes={searchNotes} {...listProps} />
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
            {/* Outside the calendar the notes column is as wide as a workspace's note list (600px).
                Paddings match the explore page's, per view. */}
            <div className={cn("w-full mx-auto", view === "calendar" ? "max-w-6xl pt-4 xl:pt-6 pb-8" : "max-w-[calc(600px+20rem)] pt-2 xl:pt-4 pb-2")}>
                <div className={cn("grid grid-cols-1 gap-x-0 gap-y-2 items-start", view !== "calendar" && "lg:grid-cols-[minmax(0,1fr)_20rem]")}>
                    <div className="flex flex-col min-w-0">
                        <div className={cn("pb-2", view === "calendar" ? "px-4" : "px-2")}>{searchControls()}</div>
                        {view === "calendar" ? (
                            <div className="px-4">
                                <NoteCalendarView
                                    queryKey={["home-calendar", query, tags, date, blockKinds]}
                                    // A picked creation day in the filters wins over the visible range.
                                    fetchNotes={(range) => searchHome({ query, tags, filters: { ...range, ...filters }, pageNumber: 1, pageSize: VIEW_PAGE_SIZE })}
                                    getLinkTo={noteLink}
                                />
                            </div>
                        ) : filtering ? searchResults : pinnedAndRecent}
                    </div>
                    {view !== "calendar" && <div className="flex flex-col gap-2 min-w-0">
                        <Section icon={Activity} title={t("pages.home.activity")}>
                            <Card>
                                {stats.data ? <ActivityHeatmap activity={stats.data.activity} selectedDay={date || null} onSelectDay={setDate} />
                                    : stats.isError ? <LoadError onRetry={() => stats.refetch()} />
                                    : <div className="h-[178px] animate-pulse rounded bg-neutral-100 dark:bg-neutral-800" />}
                            </Card>
                        </Section>
                        {stats.data && (
                            <>
                                <Section icon={Hash} title={t("pages.home.tags")}>
                                    {stats.data.tags.length === 0 ? <Empty>{t("pages.home.noTags")}</Empty>
                                        : <TagShortcuts tags={stats.data.tags} selected={tags} onToggle={toggleTag} />}
                                </Section>
                                <Section icon={BarChart3} title={t("pages.home.blocks")}>
                                    <Card><BlockKindBars blocks={stats.data.blocks} selected={blockKinds} onToggle={toggleBlockKind} /></Card>
                                </Section>
                                <Section icon={ListTodo} title={t("pages.home.tasks")}>
                                    <Card><TaskMeter tasks={stats.data.tasks} /></Card>
                                </Section>
                            </>
                        )}
                    </div>}
                </div>
            </div>
        </div>
    )
}

export default HomePage
