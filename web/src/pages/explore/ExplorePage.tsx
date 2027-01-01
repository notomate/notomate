import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Outlet, useParams, useSearchParams } from 'react-router-dom';
import { keepPreviousData, useInfiniteQuery } from '@tanstack/react-query';
import { getPublicNotes } from '@/api/note';
import NoteList from '@/components/notecard/NoteList';
import NoteListSkeleton from '@/components/notecard/NoteListSkeleton';
import useDocumentTitle from '@/hooks/use-document-title';
import useScrollRestore from '@/hooks/use-scroll-restore';
import LoadError from '@/components/loaderror/LoadError';
import { FilteredNoteListLayout } from '@/components/notefilter/FilteredNoteListLayout';
import { readFiltersFromUrl, useNoteFilters, writeFiltersToUrl } from '@/components/notefilter/note-filters';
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

    const [searchParams, setSearchParams] = useSearchParams();
    const [search, setSearch] = useState(searchParams.get('q') ?? '');
    const [debouncedSearch, setDebouncedSearch] = useState(search.trim());
    const { filters, params, update, reset, activeCount, sortChanged } = useNoteFilters(() => readFiltersFromUrl(searchParams));
    const [filterOpen, setFilterOpen] = useState(false);

    // The view lives in the URL (?view=calendar|map). An open note's URL has no
    // query, so the hidden page keeps the view it was on until the user comes back.
    const viewRef = useRef<NoteView>(parseNoteView(searchParams.get('view')));
    if (!noteId) viewRef.current = parseNoteView(searchParams.get('view'));
    const view = viewRef.current;
    // A new history entry, so Back returns to the previous view rather than leaving the page.
    const setView = (v: NoteView) => { if (v !== view) setSearchParams(urlOf(v)); };
    // So do the search and filters, so that coming back from a creator's page finds them again.
    const urlOf = (v: NoteView) => {
        const next = new URLSearchParams();
        if (v !== 'list') next.set('view', v);
        if (debouncedSearch) next.set('q', debouncedSearch);
        writeFiltersToUrl(filters, next);
        return next.toString();
    };
    const url = urlOf(view);
    useEffect(() => {
        if (!noteId && url !== searchParams.toString()) setSearchParams(url, { replace: true });
    }, [noteId, url, searchParams, setSearchParams]);

    useEffect(() => {
        const timer = setTimeout(() => setDebouncedSearch(search.trim()), 300);
        return () => clearTimeout(timer);
    }, [search]);

    const { data, isLoading, isError, refetch, isPlaceholderData, fetchNextPage, hasNextPage, isFetchingNextPage, isFetchNextPageError } = useInfiniteQuery({
        queryKey: ['explore-notes', debouncedSearch, params],
        queryFn: ({ pageParam = 1 }: { pageParam?: unknown }) =>
            getPublicNotes(Number(pageParam), PAGE_SIZE, debouncedSearch, undefined, params),
        getNextPageParam: (lastPage, allPages) =>
            lastPage.length === PAGE_SIZE ? allPages.length + 1 : undefined,
        initialPageParam: 1,
        enabled: view === 'list',
        placeholderData: keepPreviousData,
    });

    const notes = data?.pages.flat() ?? [];
    useScrollRestore(scrollRef, !noteId && view === 'list' && notes.length > 0);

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
                                <NoteViewSwitch value={view} onChange={setView} />
                            </div>
                            <NoteCalendarView
                                queryKey={['explore-calendar', debouncedSearch]}
                                fetchNotes={(filters) => searchPublicNotes({ query: debouncedSearch, filters, pageNumber: 1, pageSize: VIEW_PAGE_SIZE })}
                                getLinkTo={(note) => `/explore/notes/${note.id}`}
                                listProps={{
                                    linkKind: 'open',
                                    commentsReadOnly: true,
                                    linkCreator: true,
                                }}
                            />
                        </div>
                    </div>
                ) : view === 'map' ? (
                    <NoteMapView
                        queryKey={['explore-map', debouncedSearch]}
                        fetchNotes={(bbox) => searchPublicNotes({ query: debouncedSearch, bbox, pageNumber: 1, pageSize: VIEW_PAGE_SIZE })}
                        getLinkTo={(note) => `/explore/notes/${note.id}`}
                        listProps={{
                            linkKind: 'open',
                            commentsReadOnly: true,
                            linkCreator: true,
                        }}
                        controlsClassName="sm:w-80"
                        controls={
                            <div className="flex items-center gap-1.5">
                                <NoteSearchInput value={search} onChange={setSearch} placeholder={t("pages.explore.searchPlaceholder")} floating className="flex-1 min-w-0" />
                                <NoteViewSwitch value={view} onChange={setView} floating />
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
                            filter={{ activeCount, open: filterOpen, onOpenChange: setFilterOpen }}
                        />
                    }
                    panel={{
                        filters,
                        onChange: update,
                        onReset: reset,
                        canReset: activeCount > 0 || sortChanged,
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
                            {debouncedSearch || activeCount ? t("pages.explore.noSearchResults") : t("pages.explore.noPublicNotes")}
                        </div>
                    ) : (
                        <div className={`transition-opacity ${isPlaceholderData ? "opacity-50" : ""}`} aria-busy={isPlaceholderData}>
                            <NoteList
                                notes={notes}
                                getLinkTo={(note) => `/explore/notes/${note.id}`}
                                linkKind="open"
                                commentsReadOnly
                                linkCreator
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
