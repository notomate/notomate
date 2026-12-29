import React, { createContext, useContext, useRef, useEffect, useState } from 'react';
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
    position: { x: number; y: number };
    width: number;
    viewport: { x: number; y: number; zoom: number };
    workspaceId?: string;
    viewId: string;
    isSelected?: boolean;
    /** Shows the note's creator and time. */
    showMeta?: boolean;
    onHeightChange?: (viewObjectId: string, height: number) => void;
}

const NoteOverlay: React.FC<NoteOverlayProps> = ({ viewObjectId, noteId, name, position, width, viewport, workspaceId, isSelected = false, showMeta = false, onHeightChange }) => {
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
    const [measuredHeight, setMeasuredHeight] = useState<number>(80);

    useEffect(() => {
        onHeightChangeRef.current = onHeightChange;
    }, [onHeightChange]);

    useEffect(() => {
        const element = contentRef.current;
        if (!element) return;

        const reportHeight = (height: number) => {
            if (Math.abs(height - lastReportedHeightRef.current) > 1) {
                lastReportedHeightRef.current = height;
                setMeasuredHeight(height);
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

    if (!position || typeof position.x !== 'number' || typeof position.y !== 'number') return null;
    if (!viewport || typeof viewport.x !== 'number' || typeof viewport.y !== 'number') return null;

    const zoom = viewport.zoom || 1;
    const screenX = position.x * zoom + viewport.x;
    const screenY = position.y * zoom + viewport.y;

    const connectionPoints = isSelected ? [
        { x: width / 2, y: 0, label: 'top' },
        { x: width / 2, y: measuredHeight, label: 'bottom' },
        { x: 0, y: measuredHeight / 2, label: 'left' },
        { x: width, y: measuredHeight / 2, label: 'right' },
    ] : [];

    return (
        <div
            className="absolute pointer-events-none origin-top-left"
            style={{
                left: screenX,
                top: screenY,
                transform: `scale(${zoom})`,
            }}
        >
            <div
                ref={contentRef}
                className={`rounded-lg shadow-[0_1px_2px_rgba(0,0,0,0.06),0_4px_12px_rgba(0,0,0,0.06)] ${
                    isSelected ? 'outline outline-[1.5px] outline-offset-[6px] outline-primary' : ''
                }`}
                style={{ width: `${width}px` }}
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
            {connectionPoints.map((point) => (
                <div
                    key={point.label}
                    className="absolute h-2.5 w-2.5 rounded-full border-[1.5px] border-primary bg-white"
                    style={{
                        left: `${point.x}px`,
                        top: `${point.y}px`,
                        transform: 'translate(-50%, -50%)',
                    }}
                />
            ))}
        </div>
    );
};

export default NoteOverlay;
