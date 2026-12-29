import React, { createContext, useContext, useRef, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { FileText } from 'lucide-react';
import { getNote, type NoteData } from '@/api/note';
import NoteCard from '@/components/notecard/NoteCard';
import NoteCardSkeleton from '@/components/notecard/NoteCardSkeleton';

/** True inside a note on a board. A note there may embed a board holding the same note, so boards inside show names only. */
const InsideBoardNote = createContext(false);

const setInert = (el: HTMLDivElement | null) => { if (el) el.inert = true; };

interface NoteOverlayProps {
    viewObjectId: string;
    noteId?: string;
    name?: string;
    width: number;
    workspaceId?: string;
    /** Shows the note's creator and time. */
    showMeta?: boolean;
    onHeightChange?: (viewObjectId: string, height: number) => void;
}

const NoteOverlay: React.FC<NoteOverlayProps> = ({ viewObjectId, noteId, name, width, workspaceId, showMeta = false, onHeightChange }) => {
    const { t } = useTranslation();
    const nested = useContext(InsideBoardNote);
    const { data: note, isLoading } = useQuery<NoteData>({
        queryKey: ['note', workspaceId, noteId],
        queryFn: () => getNote(workspaceId!, noteId!),
        enabled: !!workspaceId && !!noteId && !nested,
        retry: false,
    });
    const contentRef = useRef<HTMLDivElement>(null);
    const lastReportedHeightRef = useRef<number>(0);
    const onHeightChangeRef = useRef(onHeightChange);

    useEffect(() => {
        onHeightChangeRef.current = onHeightChange;
    }, [onHeightChange]);

    useEffect(() => {
        const element = contentRef.current;
        if (!element) return;

        const reportHeight = (height: number) => {
            if (Math.abs(height - lastReportedHeightRef.current) > 1) {
                lastReportedHeightRef.current = height;
                onHeightChangeRef.current?.(viewObjectId, height);
            }
        };

        const resizeObserver = new ResizeObserver(() => {
            const height = element.offsetHeight;
            if (height > 0) reportHeight(height);
        });

        resizeObserver.observe(element);

        const rafId = requestAnimationFrame(() => {
            const initialHeight = element.offsetHeight;
            if (initialHeight > 0) reportHeight(initialHeight);
        });

        return () => {
            resizeObserver.disconnect();
            cancelAnimationFrame(rafId);
        };
    }, [viewObjectId]);

    return (
        <div
            ref={contentRef}
            className="rounded-lg shadow-[0_1px_2px_rgba(0,0,0,0.06),0_4px_12px_rgba(0,0,0,0.06)]"
            style={{ width }}
        >
            {note && !nested ? (
                <div ref={setInert}>
                    <InsideBoardNote.Provider value={true}>
                        <NoteCard note={note} showLink={false} showComments={false} showHeader={showMeta} />
                    </InsideBoardNote.Provider>
                </div>
            ) : isLoading ? (
                <NoteCardSkeleton />
            ) : (
                // No note to show: added before cards kept its id, deleted, or not visible to this user.
                <div className="flex items-center gap-2 rounded-lg border border-yellow-300/80 bg-yellow-100 p-4 text-yellow-700 dark:border-yellow-700/60 dark:bg-yellow-900/30 dark:text-yellow-400">
                    <FileText size={14} className="shrink-0" />
                    <span className="text-sm font-medium truncate">{name || t('notes.untitled')}</span>
                </div>
            )}
        </div>
    );
};

export default NoteOverlay;
