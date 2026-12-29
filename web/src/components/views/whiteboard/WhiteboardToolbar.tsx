import { ReactNode } from 'react';
import {
    Pen, Square, Circle, Diamond, Minus, Type, StickyNote, MousePointer2, Eraser, Hand, Link2,
    ImageIcon, Map as MapIcon, CalendarDays, Repeat,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import Tooltip from '@/components/tooltip/Tooltip';
import { Tool, ShapeTool, ObjectTool, TOOL_SHORTCUTS, TOOL_NUMBERS, isShapeTool, isObjectTool } from './tools/types';
import { ISLAND, ISLAND_BTN, ISLAND_BTN_ACTIVE } from './ui';

export type { Tool } from './tools/types';

interface WhiteboardToolbarProps {
    currentTool: Tool;
    setCurrentTool: (tool: Tool) => void;
    /** Last shape / object picked in the sub-menus; the main buttons re-select it. */
    shapeTool: ShapeTool;
    objectTool: ObjectTool;
    isLocked: boolean;
    /** Keeps a drawing tool picked after each use. */
    keepTool: boolean;
    onToggleKeepTool: () => void;
    /** Single-column layout: a horizontal bar (placed by the parent at the bottom) with the sub-menu above it. */
    compact?: boolean;
}

const ICON = { size: 17, strokeWidth: 1.75 };

const SHAPE_ICONS: Record<ShapeTool, ReactNode> = {
    rectangle: <Square {...ICON} />,
    diamond: <Diamond {...ICON} />,
    circle: <Circle {...ICON} />,
    line: <Minus {...ICON} />,
};

const OBJECT_ICONS: Record<ObjectTool, ReactNode> = {
    note: <StickyNote {...ICON} />,
    map: <MapIcon {...ICON} />,
    calendar: <CalendarDays {...ICON} />,
};

type Entry = { key: string; tool: Tool; icon: ReactNode; label: string; active: boolean };

/**
 * Vertical toolbox on the left edge. "Shape" and "Object" each stand for a
 * family of tools; while one of them is active its sub-menu opens beside it.
 */
const WhiteboardToolbar = ({ currentTool, setCurrentTool, shapeTool, objectTool, isLocked, keepTool, onToggleKeepTool, compact = false }: WhiteboardToolbarProps) => {
    const { t } = useTranslation();

    const entries: Entry[] = [
        { key: 'select', tool: 'select', icon: <MousePointer2 {...ICON} />, label: t('whiteboard.select'), active: currentTool === 'select' },
        { key: 'hand', tool: 'hand', icon: <Hand {...ICON} />, label: t('whiteboard.hand'), active: currentTool === 'hand' },
        { key: 'pen', tool: 'pen', icon: <Pen {...ICON} />, label: t('whiteboard.pen'), active: currentTool === 'pen' },
        {
            key: 'shape',
            tool: shapeTool,
            icon: SHAPE_ICONS[isShapeTool(currentTool) ? currentTool : shapeTool],
            label: t('whiteboard.shape'),
            active: isShapeTool(currentTool),
        },
        { key: 'edge', tool: 'edge', icon: <Link2 {...ICON} />, label: t('whiteboard.connect'), active: currentTool === 'edge' },
        { key: 'text', tool: 'text', icon: <Type {...ICON} />, label: t('whiteboard.text'), active: currentTool === 'text' },
        {
            key: 'object',
            tool: objectTool,
            icon: OBJECT_ICONS[isObjectTool(currentTool) ? currentTool : objectTool],
            label: t('whiteboard.object'),
            active: isObjectTool(currentTool),
        },
        { key: 'image', tool: 'image', icon: <ImageIcon {...ICON} />, label: t('whiteboard.image'), active: currentTool === 'image' },
        { key: 'eraser', tool: 'eraser', icon: <Eraser {...ICON} />, label: t('whiteboard.eraser'), active: currentTool === 'eraser' },
    ];

    const shapeItems: Entry[] = [
        { key: 'rectangle', tool: 'rectangle', icon: SHAPE_ICONS.rectangle, label: t('whiteboard.rectangle'), active: currentTool === 'rectangle' },
        { key: 'diamond', tool: 'diamond', icon: SHAPE_ICONS.diamond, label: t('whiteboard.diamond'), active: currentTool === 'diamond' },
        { key: 'circle', tool: 'circle', icon: SHAPE_ICONS.circle, label: t('whiteboard.circle'), active: currentTool === 'circle' },
        { key: 'line', tool: 'line', icon: SHAPE_ICONS.line, label: t('whiteboard.line'), active: currentTool === 'line' },
    ];

    const objectItems: Entry[] = [
        { key: 'note', tool: 'note', icon: OBJECT_ICONS.note, label: t('whiteboard.note'), active: currentTool === 'note' },
        { key: 'map', tool: 'map', icon: OBJECT_ICONS.map, label: t('whiteboard.map'), active: currentTool === 'map' },
        { key: 'calendar', tool: 'calendar', icon: OBJECT_ICONS.calendar, label: t('whiteboard.calendar'), active: currentTool === 'calendar' },
    ];

    const tooltipFor = (tool: Tool, label: string) => {
        const keys = [TOOL_SHORTCUTS[tool], TOOL_NUMBERS[tool]].filter(Boolean).join(' / ');
        return keys ? `${label} — ${keys}` : label;
    };

    const renderButton = (e: Entry, badge: boolean) => {
        const num = badge ? TOOL_NUMBERS[e.tool] : undefined;
        const disabled = isLocked && e.tool !== 'hand';
        const active = isLocked ? e.tool === 'hand' : e.active;
        return (
            <Tooltip key={e.key} text={tooltipFor(e.tool, e.label)} side={compact ? 'top' : 'right'}>
                <button
                    type="button"
                    onClick={() => setCurrentTool(e.tool)}
                    disabled={disabled}
                    aria-label={e.label}
                    aria-pressed={active}
                    className={`${ISLAND_BTN} relative ${active ? ISLAND_BTN_ACTIVE : ''}`}
                >
                    {e.icon}
                    {num && (
                        <span className={`pointer-events-none absolute bottom-[3px] right-[4px] hidden text-[9px] leading-none sm:block ${active ? 'text-primary-foreground/70' : 'text-neutral-400'}`}>
                            {num}
                        </span>
                    )}
                </button>
            </Tooltip>
        );
    };

    const keepLabel = t('whiteboard.keepTool');
    const keepButton = (
        <>
            <div className={`shrink-0 bg-neutral-200 dark:bg-neutral-700 ${compact ? 'mx-0.5 my-1.5 w-px' : 'mx-1.5 my-0.5 h-px'}`} />
            <Tooltip text={`${keepLabel} — Q`} side={compact ? 'top' : 'right'}>
                <button
                    type="button"
                    onClick={onToggleKeepTool}
                    disabled={isLocked}
                    aria-label={keepLabel}
                    aria-pressed={keepTool}
                    className={`${ISLAND_BTN} ${keepTool ? '!bg-primary-light !text-primary dark:!text-primary-300' : ''}`}
                >
                    <Repeat {...ICON} />
                </button>
            </Tooltip>
        </>
    );

    const subMenu = !isLocked && isShapeTool(currentTool)
        ? shapeItems
        : !isLocked && isObjectTool(currentTool)
            ? objectItems
            : null;

    if (compact) {
        return (
            <div className="flex max-w-full flex-col items-center gap-2">
                {subMenu && (
                    <div className={`${ISLAND} flex gap-0.5 p-1`} role="menu">
                        {subMenu.map(e => renderButton(e, false))}
                    </div>
                )}
                <div
                    className={`${ISLAND} flex max-w-full gap-0.5 overflow-x-auto p-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden`}
                    role="toolbar"
                    aria-orientation="horizontal"
                    aria-label={t('whiteboard.tools')}
                >
                    {entries.map(e => renderButton(e, true))}
                    {keepButton}
                </div>
            </div>
        );
    }

    return (
        <div className="absolute left-3 top-1/2 z-50 flex -translate-y-1/2 items-center gap-2">
            <div
                className={`${ISLAND} flex max-h-[calc(100vh-8rem)] flex-col gap-0.5 overflow-y-auto p-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden`}
                role="toolbar"
                aria-orientation="vertical"
                aria-label={t('whiteboard.tools')}
            >
                {entries.map(e => renderButton(e, true))}
                {keepButton}
            </div>
            {subMenu && (
                <div className={`${ISLAND} flex flex-col gap-0.5 p-1`} role="menu">
                    {subMenu.map(e => renderButton(e, false))}
                </div>
            )}
        </div>
    );
};

export default WhiteboardToolbar;
