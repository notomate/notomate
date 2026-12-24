import { useCallback, useRef, useState } from 'react';
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Search } from 'lucide-react';
import { createViewObject } from '@/api/view';
import { getNotes, type NoteData } from '@/api/note';
import Loader from '@/components/loader/Loader';
import NoteCard from '@/components/notecard/NoteCard';
import useDebounce from '@/hooks/use-debounce';
import { useToastStore } from '@/stores/toast';
import * as Dialog from '@radix-ui/react-dialog';
import { WhiteboardNoteData } from '@/types/view';
import { extractTextFromTipTapJSON } from '@/utils/tiptap';

const PAGE_SIZE = 20;

const setInert = (el: HTMLDivElement | null) => { if (el) el.inert = true; };

/** A note shown as its card. The card's own links and players are off, so a click anywhere picks the note. */
const PickableNote = ({ note, disabled, onPick }: { note: NoteData; disabled: boolean; onPick: () => void }) => {
    const { t } = useTranslation();
    return (
        <div className={`relative max-h-72 overflow-hidden rounded-lg border dark:border-neutral-700 ${disabled ? 'opacity-50' : ''}`}>
            <div ref={setInert} className="-m-px">
                <NoteCard note={note} showLink={false} showComments={false} />
            </div>
            <button
                type="button"
                onClick={onPick}
                disabled={disabled}
                aria-label={note.title || extractTextFromTipTapJSON(note.content || '').substring(0, 100) || t('notes.untitled')}
                className="absolute inset-0 rounded-lg transition-colors hover:bg-neutral-900/5 dark:hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
            />
        </div>
    );
};

interface AddElementDialogProps {
    workspaceId: string;
    viewId: string;
    isOpen: boolean;
    onOpenChange: (open: boolean) => void;
    onElementAdded?: (element: any) => void;
    /** World position of the click that opened the dialog (the note's top-left). */
    position?: { x: number; y: number };
}

const AddElementDialog = ({
    workspaceId,
    viewId,
    isOpen,
    onOpenChange,
    onElementAdded,
    position: clickPosition,
}: AddElementDialogProps) => {
    const { t } = useTranslation();
    const { addToast } = useToastStore();
    const queryClient = useQueryClient();
    const [searchQuery, setSearchQuery] = useState('');

    // Fetch notes
    const [query, setQuery] = useState('');
    const applyQuery = useDebounce(setQuery, 300);
    const { data, isLoading, fetchNextPage, hasNextPage, isFetchingNextPage } = useInfiniteQuery({
        queryKey: ['notes', workspaceId, 'whiteboard-picker', query],
        queryFn: ({ pageParam }): Promise<NoteData[]> => getNotes(workspaceId, pageParam, PAGE_SIZE, query),
        getNextPageParam: (lastPage, pages) => lastPage.length === PAGE_SIZE ? pages.length + 1 : undefined,
        initialPageParam: 1,
        enabled: isOpen
    });
    const notes = data?.pages.flat() ?? [];

    const observerRef = useRef<IntersectionObserver | null>(null);
    const loadMoreRef = useCallback((node: HTMLDivElement | null) => {
        observerRef.current?.disconnect();
        if (!node || !hasNextPage || isFetchingNextPage) return;
        observerRef.current = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) fetchNextPage(); });
        observerRef.current.observe(node);
    }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

    const addElementMutation = useMutation({
        mutationFn: async (note: NoteData) => {
            const position = clickPosition ?? { x: 100, y: 100 };

            const noteTitle = note.title || extractTextFromTipTapJSON(note.content || '').substring(0, 50) || t('notes.untitled') || 'Untitled';

            const noteData: WhiteboardNoteData = {
                noteId: note.id,
                position,
                width: 768
            };
            const viewObject = await createViewObject(workspaceId, viewId, {
                name: noteTitle,
                type: 'whiteboard_note',
                data: JSON.stringify(noteData)
            });

            return viewObject;
        },
        onSuccess: (newObject) => {
            queryClient.invalidateQueries({ queryKey: ['view-objects', workspaceId, viewId] });

            // Notify parent component to send WebSocket update
            if (onElementAdded && newObject) {
                onElementAdded({
                    id: newObject.id,
                    type: newObject.type,
                    name: newObject.name,
                    data: newObject.data
                });
            }

            onOpenChange(false);
            setSearchQuery('');
            applyQuery('');
        },
        onError: () => {
            addToast({ title: t('views.objectCreatedError'), type: 'error' });
        }
    });

    return (
        <Dialog.Root open={isOpen} onOpenChange={onOpenChange}>
            <Dialog.Portal>
                <Dialog.Overlay className="fixed inset-0 bg-black/50 z-modal-backdrop" />
                <Dialog.Content className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 bg-white dark:bg-neutral-800 rounded-lg shadow-xl p-6 w-[90vw] max-w-[500px] max-h-[80vh] overflow-y-auto z-modal">
                    <Dialog.Title className="text-xl font-semibold mb-4">
                        {t('whiteboard.addNote') || 'Add Note'}
                    </Dialog.Title>

                    {/* Search */}
                    <div className="mb-4">
                        <div className="relative">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" size={16} />
                            <input
                                type="text"
                                value={searchQuery}
                                onChange={(e) => { setSearchQuery(e.target.value); applyQuery(e.target.value); }}
                                placeholder={t('whiteboard.searchNotes') || 'Search notes'}
                                className="w-full pl-10 pr-4 py-2 rounded-lg border dark:border-neutral-600 bg-white dark:bg-neutral-800"
                            />
                        </div>
                    </div>

                    {/* Notes List */}
                    <div className="space-y-2">
                        {isLoading ? <Loader /> : notes.length > 0 ? (
                            notes.map((note) => (
                                <PickableNote
                                    key={note.id}
                                    note={note}
                                    disabled={addElementMutation.isPending}
                                    onPick={() => addElementMutation.mutate(note)}
                                />
                            ))
                        ) : (
                            <p className="text-center text-muted-foreground py-8">
                                {query
                                    ? (t('whiteboard.noResultsFound') || 'No results found')
                                    : (t('whiteboard.noNotes') || 'No notes available')}
                            </p>
                        )}
                        {hasNextPage && <div ref={loadMoreRef}><Loader /></div>}
                    </div>

                    <div className="mt-6 flex justify-end">
                        <Dialog.Close asChild>
                            <button className="px-4 py-2 border dark:border-neutral-600 rounded-lg hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors">
                                {t('common.cancel')}
                            </button>
                        </Dialog.Close>
                    </div>
                </Dialog.Content>
            </Dialog.Portal>
        </Dialog.Root>
    );
};

export default AddElementDialog;
