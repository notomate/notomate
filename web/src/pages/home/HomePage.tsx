import { ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react"
import { Link, Navigate, useSearchParams } from "react-router-dom"
import { keepPreviousData, useInfiniteQuery, useQuery } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { Activity, BarChart3, Clock, Hash, Layers, ListTodo, Pin } from "lucide-react"
import { getHome, getHomeStats, type HomeWorkspace } from "@/api/home"
import { searchHome } from "@/api/search"
import type { NoteData } from "@/api/note"
import type { ChannelData } from "@/api/channel"
import useDocumentTitle from "@/hooks/use-document-title"
import LoadError from "@/components/loaderror/LoadError"
import NoteList from "@/components/notecard/NoteList"
import NoteListSkeleton from "@/components/notecard/NoteListSkeleton"
import NoteSearchInput from "@/components/noteviews/NoteSearchInput"
import ActivityHeatmap, { HEATMAP_WEEKS } from "@/components/homestats/ActivityHeatmap"
import { BlockKindBars, TaskMeter } from "@/components/homestats/BlockStats"
import NoteCalendarView from "@/components/noteviews/NoteCalendarView"
import NoteMapView from "@/components/noteviews/NoteMapView"
import NoteViewSwitch from "@/components/noteviews/NoteViewSwitch"
import { VIEW_PAGE_SIZE, parseNoteView, type NoteView } from "@/components/noteviews/note-views"

const SEARCH_PAGE_SIZE = 20
const PINNED_PREVIEW = 5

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

/** The workspaces with their channels, as shortcuts. */
const WorkspaceChannels = ({ workspaces, channels }: { workspaces: HomeWorkspace[], channels: ChannelData[] }) => {
    const { t } = useTranslation()
    const byWorkspace = useMemo(() => {
        const map = new Map<string, ChannelData[]>()
        for (const c of channels) map.set(c.workspace_id, [...(map.get(c.workspace_id) ?? []), c])
        return map
    }, [channels])

    return (
        <div className="px-4 flex flex-col gap-2">
            {workspaces.map((w) => {
                const list = byWorkspace.get(w.id) ?? []
                return (
                    <div key={w.id} className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-3">
                        <Link to={`/workspaces/${w.id}`} className="block text-sm font-medium text-gray-900 dark:text-gray-100 truncate hover:underline">
                            {w.name}
                        </Link>
                        {list.length === 0 ? (
                            <Link to={`/workspaces/${w.id}/messaging`} className="mt-1 block text-xs text-muted-foreground hover:underline">
                                {t("pages.home.noChannels")}
                            </Link>
                        ) : (
                            <ul className="mt-1.5 list-none flex flex-col">
                                {list.map((c) => (
                                    <li key={c.id}>
                                        <Link
                                            to={`/workspaces/${w.id}/messaging/${c.id}`}
                                            className="flex items-center gap-1.5 -mx-1.5 px-1.5 py-1 rounded-md text-sm text-gray-700 dark:text-gray-300 hover:bg-neutral-100 dark:hover:bg-neutral-800"
                                        >
                                            <Hash size={14} className="shrink-0 text-muted-foreground" />
                                            <span className="truncate">{c.name}</span>
                                        </Link>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>
                )
            })}
        </div>
    )
}

/**
 * The home page: recent and pinned notes and the channels of every workspace
 * the user belongs to, and a search across all of them.
 */
const HomePage = () => {
    const { t } = useTranslation()
    useDocumentTitle(t("menu.home"))
    const scrollRef = useRef<HTMLDivElement | null>(null)
    const observerRef = useRef<IntersectionObserver | null>(null)

    // The keywords live in the URL so going back to the page keeps the search.
    const [searchParams, setSearchParams] = useSearchParams()
    const [search, setSearch] = useState(searchParams.get("q") ?? "")
    const query = searchParams.get("q")?.trim() ?? ""
    // The view lives in the URL too (?view=calendar|map), like a workspace's notes.
    const view = parseNoteView(searchParams.get("view"))
    // Typing replaces the history entry; switching views adds one, so Back
    // returns to the previous view rather than leaving the page.
    const setParams = useCallback((q: string, v: NoteView, replace = true) => {
        const next: Record<string, string> = {}
        if (q) next.q = q
        if (v !== "list") next.view = v
        setSearchParams(next, { replace })
    }, [setSearchParams])
    const setView = (v: NoteView) => { if (v !== view) setParams(query, v, false) }
    useEffect(() => {
        const timer = setTimeout(() => {
            const q = search.trim()
            if (q !== query) setParams(q, view)
        }, 300)
        return () => clearTimeout(timer)
    }, [search, query, view, setParams])

    const [showAllPinned, setShowAllPinned] = useState(false)

    const home = useQuery({ queryKey: ["home"], queryFn: getHome, refetchOnMount: "always" })
    const stats = useQuery({ queryKey: ["home-stats", HEATMAP_WEEKS], queryFn: () => getHomeStats(HEATMAP_WEEKS * 7), refetchOnMount: "always" })

    const results = useInfiniteQuery({
        queryKey: ["home-search", query],
        queryFn: ({ pageParam }) => searchHome({ query, pageNumber: Number(pageParam), pageSize: SEARCH_PAGE_SIZE }),
        getNextPageParam: (last, all) => last.notes.length === SEARCH_PAGE_SIZE ? all.length + 1 : undefined,
        initialPageParam: 1,
        enabled: query !== "" && view === "list",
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

    const workspaceNames = useMemo(
        () => new Map((home.data?.workspaces ?? []).map((w) => [w.id, w.name])),
        [home.data?.workspaces]
    )
    const noteLink = (note: NoteData) => `/workspaces/${note.workspace_id}/notes/${note.id}`
    const badge = (note: NoteData) => note.workspace_id
        ? { name: workspaceNames.get(note.workspace_id) ?? "", linkTo: `/workspaces/${note.workspace_id}` }
        : undefined
    const listProps = { getLinkTo: noteLink, getWorkspaceBadge: badge, maxNodes: 8 }

    if (home.data && home.data.workspaces.length === 0) {
        return <Navigate to="/workspace-setup" replace />
    }

    const searchNotes = results.data?.pages.flatMap((p) => p.notes) ?? []
    const pending = results.data?.pages[0]?.pending ?? 0
    const pinned = home.data?.pinned ?? []

    const searchControls = (floating?: boolean) => (
        <div className="flex items-center gap-2">
            <NoteSearchInput value={search} onChange={setSearch} placeholder={t("pages.home.searchPlaceholder")} floating={floating} className="flex-1 min-w-0" />
            <NoteViewSwitch value={view} onChange={setView} floating={floating} />
        </div>
    )

    if (view === "map") {
        return (
            <div className="h-full">
                <NoteMapView
                    queryKey={["home-map", query]}
                    fetchNotes={(bbox) => searchHome({ query, bbox, pageNumber: 1, pageSize: VIEW_PAGE_SIZE })}
                    getLinkTo={noteLink}
                    listProps={{ getWorkspaceBadge: badge }}
                    controls={searchControls(true)}
                />
            </div>
        )
    }

    const pinnedAndRecent = home.isError && !home.data ? (
        <LoadError onRetry={() => home.refetch()} />
    ) : (
        <>
            <Section
                icon={Pin}
                title={t("common.pinned")}
                action={pinned.length > PINNED_PREVIEW && (
                    <button onClick={() => setShowAllPinned((v) => !v)} className="text-xs font-normal text-muted-foreground hover:underline">
                        {showAllPinned ? t("pages.home.showLess") : t("pages.home.showAll", { count: pinned.length })}
                    </button>
                )}
            >
                {home.isLoading ? <NoteListSkeleton count={2} />
                    : pinned.length === 0 ? <Empty>{t("pages.home.noPinned")}</Empty>
                    : <NoteList notes={showAllPinned ? pinned : pinned.slice(0, PINNED_PREVIEW)} {...listProps} />}
            </Section>
            <Section icon={Clock} title={t("pages.home.recent")}>
                {home.isLoading ? <NoteListSkeleton count={3} />
                    : home.data!.recent.length === 0 ? <Empty>{t("pages.home.noRecent")}</Empty>
                    : <NoteList notes={home.data!.recent} {...listProps} />}
            </Section>
        </>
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
                        : <div ref={loadMoreRef} className="h-2" />}
                    {results.isFetchingNextPage && <NoteListSkeleton count={3} />}
                </div>
            )}
        </Section>
    )

    return (
        <div ref={scrollRef} className="h-full overflow-auto bg-neutral-50 dark:bg-neutral-950">
            <div className="w-full max-w-6xl mx-auto pt-4 xl:pt-6 pb-8 flex flex-col gap-4">
                <h1 className="hidden lg:block px-4 text-xl font-semibold text-gray-900 dark:text-gray-100">{t("menu.home")}</h1>
                <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_20rem] gap-6 items-start">
                    <div className="flex flex-col gap-6 min-w-0">
                        <div className="px-4">{searchControls()}</div>
                        {view === "calendar" ? (
                            <div className="px-4">
                                <NoteCalendarView
                                    queryKey={["home-calendar", query]}
                                    fetchNotes={(range) => searchHome({ query, filters: range, pageNumber: 1, pageSize: VIEW_PAGE_SIZE })}
                                    getLinkTo={noteLink}
                                    listProps={{ getWorkspaceBadge: badge }}
                                />
                            </div>
                        ) : query ? searchResults : pinnedAndRecent}
                    </div>
                    <div className="flex flex-col gap-6 min-w-0">
                        <Section icon={Activity} title={t("pages.home.activity")}>
                            <Card>
                                {stats.data ? <ActivityHeatmap activity={stats.data.activity} />
                                    : stats.isError ? <LoadError onRetry={() => stats.refetch()} />
                                    : <div className="h-[132px] animate-pulse rounded bg-neutral-100 dark:bg-neutral-800" />}
                            </Card>
                        </Section>
                        {stats.data && (
                            <>
                                <Section icon={BarChart3} title={t("pages.home.blocks")}>
                                    <Card><BlockKindBars blocks={stats.data.blocks} /></Card>
                                </Section>
                                <Section icon={ListTodo} title={t("pages.home.tasks")}>
                                    <Card><TaskMeter tasks={stats.data.tasks} /></Card>
                                </Section>
                            </>
                        )}
                        <Section icon={Hash} title={t("pages.home.workspacesAndChannels")}>
                            {home.data && <WorkspaceChannels workspaces={home.data.workspaces} channels={home.data.channels} />}
                        </Section>
                    </div>
                </div>
            </div>
        </div>
    )
}

export default HomePage
