import { CalendarDays, Map as MapIcon, LayoutGrid } from 'lucide-react';
import { ViewType } from '../../../types/view';

interface ViewRefOverlayProps {
    name: string;
    viewType?: ViewType;
    width: number;
    height: number;
}

/** A map / calendar view embedded on the board as a card. */
const ViewRefOverlay = ({ name, viewType, width, height }: ViewRefOverlayProps) => {
    const Icon = viewType === 'map' ? MapIcon : viewType === 'calendar' ? CalendarDays : LayoutGrid;
    return (
        <div
            className="flex flex-col items-center justify-center gap-2 rounded-xl border border-neutral-200 bg-white p-4 text-neutral-600 shadow-[0_4px_12px_rgba(0,0,0,0.12)] dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-300"
            style={{ width, height }}
        >
            <Icon size={28} strokeWidth={1.5} className="text-primary" />
            <span className="max-w-full truncate text-sm font-medium">{name}</span>
        </div>
    );
};

export default ViewRefOverlay;
