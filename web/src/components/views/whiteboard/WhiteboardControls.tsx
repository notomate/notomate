import { Lock, LockOpen, Maximize, Minus, Plus, Redo2, Undo2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import Tooltip from '@/components/tooltip/Tooltip';
import { ISLAND, ISLAND_BTN, ISLAND_BTN_ACTIVE } from './ui';

interface WhiteboardControlsProps {
    zoom: number;
    readOnly: boolean;
    isLocked: boolean;
    canUndo: boolean;
    canRedo: boolean;
    onUndo: () => void;
    onRedo: () => void;
    onZoomIn: () => void;
    onZoomOut: () => void;
    onResetZoom: () => void;
    onFit: () => void;
    onToggleLock: () => void;
    /** Single-column layout: sits at the top centre and leaves zoom in / out to pinch. */
    compact?: boolean;
}

const BTN = `${ISLAND_BTN} !h-8 !w-8`;
const Divider = () => <div className="mx-0.5 h-5 w-px shrink-0 bg-neutral-200 dark:bg-neutral-700" />;

/** Bottom-centre bar: undo / redo, zoom and the canvas lock. */
const WhiteboardControls = ({
    zoom, readOnly, isLocked, canUndo, canRedo,
    onUndo, onRedo, onZoomIn, onZoomOut, onResetZoom, onFit, onToggleLock, compact = false,
}: WhiteboardControlsProps) => {
    const { t } = useTranslation();
    const tipSide = compact ? 'bottom' : 'top';
    const lockLabel = isLocked ? t('whiteboard.unlock') : t('whiteboard.lock');

    return (
        <div className={`${ISLAND} absolute left-1/2 z-50 flex -translate-x-1/2 items-center gap-0.5 ${compact ? 'top-3 p-0.5' : 'bottom-3 px-1.5 py-1'}`}>
            {!readOnly && (
                <>
                    <Tooltip text={`${t('whiteboard.undo')} (Ctrl Z)`} side={tipSide}>
                        <button type="button" onClick={onUndo} disabled={!canUndo || isLocked} aria-label={t('whiteboard.undo')} className={BTN}>
                            <Undo2 size={15} />
                        </button>
                    </Tooltip>
                    <Tooltip text={`${t('whiteboard.redo')} (Ctrl Shift Z)`} side={tipSide}>
                        <button type="button" onClick={onRedo} disabled={!canRedo || isLocked} aria-label={t('whiteboard.redo')} className={BTN}>
                            <Redo2 size={15} />
                        </button>
                    </Tooltip>
                    <Divider />
                </>
            )}
            {!compact && (
                <Tooltip text={`${t('whiteboard.zoomOut')} (Ctrl −)`} side={tipSide}>
                    <button type="button" onClick={onZoomOut} aria-label={t('whiteboard.zoomOut')} className={BTN}>
                        <Minus size={15} />
                    </button>
                </Tooltip>
            )}
            <Tooltip text={`${t('whiteboard.resetZoom')} (Ctrl 0)`} side={tipSide}>
                <button
                    type="button"
                    onClick={onResetZoom}
                    className="h-8 min-w-[3rem] rounded-md px-1 font-mono text-xs tabular-nums text-neutral-700 transition-colors hover:bg-neutral-100 dark:text-neutral-200 dark:hover:bg-neutral-700"
                >
                    {Math.round(zoom * 100)}%
                </button>
            </Tooltip>
            {!compact && (
                <Tooltip text={`${t('whiteboard.zoomIn')} (Ctrl +)`} side={tipSide}>
                    <button type="button" onClick={onZoomIn} aria-label={t('whiteboard.zoomIn')} className={BTN}>
                        <Plus size={15} />
                    </button>
                </Tooltip>
            )}
            <Tooltip text={`${t('whiteboard.fitToScreen')} (Shift 1)`} side={tipSide}>
                <button type="button" onClick={onFit} aria-label={t('whiteboard.fitToScreen')} className={BTN}>
                    <Maximize size={14} />
                </button>
            </Tooltip>
            {!readOnly && (
                <>
                    <Divider />
                    <Tooltip text={lockLabel} side={tipSide}>
                        <button
                            type="button"
                            onClick={onToggleLock}
                            aria-label={lockLabel}
                            aria-pressed={isLocked}
                            className={`${BTN} ${isLocked ? ISLAND_BTN_ACTIVE : ''}`}
                        >
                            {isLocked ? <Lock size={15} /> : <LockOpen size={15} />}
                        </button>
                    </Tooltip>
                </>
            )}
        </div>
    );
};

export default WhiteboardControls;
