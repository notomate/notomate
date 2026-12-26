import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Outlet, useParams, useSearchParams } from 'react-router-dom';
import { keepPreviousData, useInfiniteQuery } from '@tanstack/react-query';
import { getPublicNotes } from '@/api/note';
import NoteList from '@/components/notecard/NoteList';
import NoteListSkeleton from '@/components/notecard/NoteListSkeleton';
import CreatorFilterChip, { type CreatorFilter } from '@/components/notecard/CreatorFilterChip';
import useDocumentTitle from '@/hooks/use-document-title';
import LoadError from '@/components/loaderror/LoadError';
import { FilteredNoteListLayout } from '@/components/notefilter/FilteredNoteListLayout';
import { useNoteFilters } from '@/components/notefilter/note-filters';
import { useTranslation } from 'react-i18next';
import { searchPublicNotes } from '@/api/search';
import NoteCalendarView from '@/components/noteviews/NoteCalendarView';
import NoteMapView from '@/components/noteviews/NoteMapView';
import NoteSearchControls from '@/components/noteviews/NoteSearchControls';
import NoteSearchInput from '@/components/noteviews/NoteSearchInput';
import NoteViewSwitch from '@/components/noteviews/NoteViewSwitch';
import { VIEW_PAGE_SIZE, parseNoteView, type NoteView } from '@/components/noteviews/note-views';

const PAGE_SIZE = 20;

const ExplorePage: React.FC = () => {
    const { t } = useTranslation();
    const { noteId } = useParams<{ noteId?: string }>();
    // An open note names the tab itself.
    useDocumentTitle(noteId ? undefined : t('menu.explore'));
    const observerRef = useRef<IntersectionObserver | null>(null);
    const scrollRef = useRef<HTMLDivElement | null>(null);

    const [search, setSearch] = useState('');
    const [debouncedSearch, setDebouncedSearch] = useState('');
    const [creator, setCreator] = useState<CreatorFilter | null>(null);
    const { filters, params, update, reset, activeCount, sortChanged } = useNoteFilters();
    const [filterOpen, setFilterOpen] = useState(false);
    const totalActive = activeCount + (creator ? 1 : 0);

    // The view lives in the URL (?view=calendar|map). An open note's URL has no
    // query, so the hidden page keeps the view it was on until the user comes back.
    const [searchParams, setSearchParams] = useSearchParams();
    const viewRef = useRef<NoteView>(parseNoteView(searchParams.get('view')));
    if (!noteId) viewRef.current = parseNoteView(searchParams.get('view'));
    const view = viewRef.current;
    // A new history entry, so Back returns to the previous view rather than leaving the page.
    const setView = (v: NoteView) => { if (v !== view) setSearchParams(v === 'list' ? {} : { view: v }); };

    useEffect(() => {
        const timer = setTimeout(() => setDebouncedSearch(search.trim()), 300);
        return () => clearTimeout(timer);
    }, [search]);

    const { data, isLoading, isError, refetch, isPlaceholderData, fetchNextPage, hasNextPage, isFetchingNextPage, isFetchNextPageError } = useInfiniteQuery({
        queryKey: ['explore-notes', debouncedSearch, creator?.id, params],
        queryFn: ({ pageParam = 1 }: { pageParam?: unknown }) =>
            getPublicNotes(Number(pageParam), PAGE_SIZE, debouncedSearch, creator?.id, params),
        getNextPageParam: (lastPage, allPages) =>
            lastPage.length === PAGE_SIZE ? allPages.length + 1 : undefined,
        initialPageParam: 1,
        enabled: view === 'list',
        placeholderData: keepPreviousData,
    });

    const notes = data?.pages.flat() ?? [];

    const loadMoreRef = useCallback((node: HTMLDivElement | null) => {
        if (observerRef.current) observerRef.current.disconnect();
        if (node && hasNextPage && !isFetchingNextPage && !isPlaceholderData) {
            observerRef.current = new IntersectionObserver(
                (entries) => { if (entries[0].isIntersecting) fetchNextPage() },
                { root: scrollRef.current, rootMargin: '200px', threshold: 0.1 }
            );
            observerRef.current.observe(node);
        }
    }, [hasNextPage, isFetchingNextPage, isPlaceholderData, fetchNextPage]);

    return (
        <div className="h-full">
            {noteId && <Outlet />}
            {/* Kept mounted while a note is open so going back restores the search and scroll position. */}
            <div className={`h-full ${noteId ? "hidden" : ""}`}>
                {view === 'calendar' ? (
                    <div className="h-full overflow-auto bg-neutral-50 dark:bg-neutral-950">
                        <div className="w-full max-w-6xl mx-auto px-4 pt-4 xl:pt-6 pb-8">
                            <div className="flex flex-wrap items-center gap-2 mb-3">
                                <NoteSearchInput value={search} onChange={setSearch} placeholder={t("pages.explore.searchPlaceholder")} className="flex-1 min-w-[12rem] lg:max-w-xs lg:ml-auto" />
                                {creator && <CreatorFilterChip creator={creator} onClear={() => setCreator(null)} />}
                                <NoteViewSwitch value={view} onChange={setView} />
                            </div>
                            <NoteCalendarView
                                queryKey={['explore-calendar', debouncedSearch, creator?.id]}
                                fetchNotes={(filters) => searchPublicNotes({ query: debouncedSearch, creatorId: creator?.id, filters, pageNumber: 1, pageSize: VIEW_PAGE_SIZE })}
                                getLinkTo={(note) => `/explore/notes/${note.id}`}
                                listProps={{
                                    linkKind: 'open',
                                    commentsReadOnly: true,
                                    onCreatorClick: (note) => setCreator({ id: note.created_by_id!, name: note.created_by ?? '', avatarUrl: note.created_by_avatar_url }),
                                }}
                            />
                        </div>
                    </div>
                ) : view === 'map' ? (
                    <NoteMapView
                        queryKey={['explore-map', debouncedSearch, creator?.id]}
                        fetchNotes={(bbox) => searchPublicNotes({ query: debouncedSearch, creatorId: creator?.id, bbox, pageNumber: 1, pageSize: VIEW_PAGE_SIZE })}
                        getLinkTo={(note) => `/explore/notes/${note.id}`}
                        listProps={{
                            linkKind: 'open',
                            commentsReadOnly: true,
                            onCreatorClick: (note) => setCreator({ id: note.created_by_id!, name: note.created_by ?? '', avatarUrl: note.created_by_avatar_url }),
                        }}
                        controlsClassName="sm:w-80"
                        controls={
                            <div className="flex flex-col gap-1.5">
                                <div className="flex items-center gap-1.5">
                                    <NoteSearchInput value={search} onChange={setSearch} placeholder={t("pages.explore.searchPlaceholder")} floating className="flex-1 min-w-0" />
                                    <NoteViewSwitch value={view} onChange={setView} floating />
                                </div>
                                {creator && <div className="self-start"><CreatorFilterChip creator={creator} onClear={() => setCreator(null)} /></div>}
                            </div>
                        }
                    />
                ) : (
                <FilteredNoteListLayout
                    scrollRef={scrollRef}
                    controls={
                        <NoteSearchControls
                            search={search}
                            onSearchChange={setSearch}
                            placeholder={t("pages.explore.searchPlaceholder")}
                            view={view}
                            onViewChange={setView}
                            filter={{ activeCount: totalActive, open: filterOpen, onOpenChange: setFilterOpen }}
                            chips={creator && <CreatorFilterChip creator={creator} onClear={() => setCreator(null)} />}
                        />
                    }
                    panel={{
                        filters,
                        onChange: update,
                        onReset: () => { reset(); setCreator(null); },
                        canReset: totalActive > 0 || sortChanged,
                        creator: creator
                            ? <div><CreatorFilterChip creator={creator} onClear={() => setCreator(null)} /></div>
                            : <p className="text-xs text-muted-foreground">{t("noteFilter.creatorHint")}</p>,
                    }}
                    filterOpen={filterOpen}
                    onFilterOpenChange={setFilterOpen}
                >
                    {isLoading ? (
                        <NoteListSkeleton />
                    ) : isError && !data ? (
                        <LoadError onRetry={() => refetch()} />
                    ) : notes.length === 0 ? (
                        <div className="text-center text-muted-foreground py-16 text-sm">
                            {debouncedSearch || totalActive ? t("pages.explore.noSearchResults") : t("pages.explore.noPublicNotes")}
                        </div>
                    ) : (
                        <div className={`transition-opacity ${isPlaceholderData ? "opacity-50" : ""}`} aria-busy={isPlaceholderData}>
                            <NoteList
                                notes={notes}
                                getLinkTo={(note) => `/explore/notes/${note.id}`}
                                linkKind="open"
                                commentsReadOnly
                                onCreatorClick={(note) => {
                                    setCreator({ id: note.created_by_id!, name: note.created_by ?? '', avatarUrl: note.created_by_avatar_url });
                                    scrollRef.current?.scrollTo({ top: 0 });
                                }}
                            />
                            {isFetchNextPageError && !isFetchingNextPage
                                ? <LoadError onRetry={() => fetchNextPage()} />
                                : <div ref={loadMoreRef} className="h-2" />}
                            {isFetchingNextPage && <NoteListSkeleton count={3} />}
                        </div>
                    )}
                </FilteredNoteListLayout>
                )}
            </div>
        </div>
    );
};

export default ExplorePage;
