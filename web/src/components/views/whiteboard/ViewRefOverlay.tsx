import React from 'react';
import { CalendarDays, Map as MapIcon, LayoutGrid } from 'lucide-react';
import { WhiteboardViewRefData } from '../../../types/view';
import { Viewport } from './tools/types';
import { VIEW_REF_SIZE } from './ui';

interface ViewRefOverlayProps {
    name: string;
    data: WhiteboardViewRefData;
    viewport: Viewport;
}

/** A map / calendar view embedded on the board as a card. */
const ViewRefOverlay: React.FC<ViewRefOverlayProps> = ({ name, data, viewport }) => {
    if (!data?.position) return null;
    const { x: panX, y: panY, zoom } = viewport;
    const width = data.width || VIEW_REF_SIZE.width;
    const height = data.height || VIEW_REF_SIZE.height;
    const Icon = data.viewType === 'map' ? MapIcon : data.viewType === 'calendar' ? CalendarDays : LayoutGrid;

    return (
        <div
            className="absolute pointer-events-none origin-top-left"
            style={{ left: data.position.x * zoom + panX, top: data.position.y * zoom + panY, transform: `scale(${zoom})` }}
        >
            <div
                className={`flex flex-col items-center justify-center gap-2 rounded-xl border border-neutral-200 bg-white p-4 text-neutral-600 shadow-[0_4px_12px_rgba(0,0,0,0.12)] dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-300`}
                style={{ width, height }}
            >
                <Icon size={28} strokeWidth={1.5} className="text-primary" />
                <span className="max-w-full truncate text-sm font-medium">{name}</span>
            </div>
        </div>
    );
};

export default ViewRefOverlay;
