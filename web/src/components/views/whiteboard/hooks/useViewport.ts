import { RefObject, useCallback, useEffect, useRef, useState } from 'react';
import { Bounds, Point, Viewport } from '../tools/types';

export const MIN_ZOOM = 0.1;
export const MAX_ZOOM = 10;

const clampZoom = (zoom: number) => Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, zoom));

/** The viewport after zooming with one point of the screen held still. */
const zoomAt = (v: Viewport, zoom: number, at: Point): Viewport => {
    const next = clampZoom(zoom);
    const k = next / v.zoom;
    return { zoom: next, x: at.x - (at.x - v.x) * k, y: at.y - (at.y - v.y) * k };
};

const readSaved = (key: string | null): Viewport | null => {
    if (!key) return null;
    try {
        const v = JSON.parse(localStorage.getItem(key) ?? 'null');
        return v && [v.x, v.y, v.zoom].every(Number.isFinite) ? { x: v.x, y: v.y, zoom: clampZoom(v.zoom) } : null;
    } catch {
        return null;
    }
};

interface UseViewportOptions {
    containerRef: RefObject<HTMLDivElement | null>;
    /** Where this browser remembers the view of this board; null = nowhere. */
    storageKey: string | null;
}

export const useViewport = ({ containerRef, storageKey }: UseViewportOptions) => {
    const [saved] = useState(() => readSaved(storageKey));
    const [viewport, setState] = useState<Viewport>(saved ?? { x: 0, y: 0, zoom: 1 });
    // Always the latest, for handlers that run between two renders
    const viewportRef = useRef(viewport);

    const setViewport = useCallback((next: Viewport | ((v: Viewport) => Viewport)) => {
        viewportRef.current = typeof next === 'function' ? next(viewportRef.current) : next;
        setState(viewportRef.current);
    }, []);

    useEffect(() => {
        if (!storageKey) return;
        const timer = setTimeout(() => {
            try {
                localStorage.setItem(storageKey, JSON.stringify(viewport));
            } catch {
                // Storage full or blocked: the view just isn't remembered
            }
        }, 400);
        return () => clearTimeout(timer);
    }, [storageKey, viewport]);

    const size = useCallback(() => {
        const r = containerRef.current?.getBoundingClientRect();
        return { width: r?.width ?? 0, height: r?.height ?? 0 };
    }, [containerRef]);

    const zoomBy = useCallback((factor: number, at?: Point) => {
        const { width, height } = size();
        setViewport(v => zoomAt(v, v.zoom * factor, at ?? { x: width / 2, y: height / 2 }));
    }, [setViewport, size]);

    const resetZoom = useCallback(() => {
        const { width, height } = size();
        setViewport(v => zoomAt(v, 1, { x: width / 2, y: height / 2 }));
    }, [setViewport, size]);

    const panBy = useCallback((dx: number, dy: number) => {
        setViewport(v => ({ ...v, x: v.x + dx, y: v.y + dy }));
    }, [setViewport]);

    /** Centres a box, zoomed so that all of it shows. */
    const fit = useCallback((b: Bounds, opts: { maxZoom?: number; padding?: number } = {}) => {
        const { width, height } = size();
        if (!width || !height) return;
        const padding = opts.padding ?? Math.min(80, width * 0.12, height * 0.12);
        const zoom = Math.max(MIN_ZOOM, Math.min(
            opts.maxZoom ?? 2,
            (width - padding * 2) / Math.max(1, b.width),
            (height - padding * 2) / Math.max(1, b.height),
        ));
        setViewport({ zoom, x: width / 2 - (b.x + b.width / 2) * zoom, y: height / 2 - (b.y + b.height / 2) * zoom });
    }, [setViewport, size]);

    return { viewport, viewportRef, setViewport, zoomBy, resetZoom, panBy, fit, wasSaved: !!saved };
};
