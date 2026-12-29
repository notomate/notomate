import { useCallback, useRef, useState } from 'react';
import {
    Bounds, EdgeObject, Point, ResizeHandle, SceneObject, ShapeObject, StrokeObject, Tool, Viewport, isShapeTool, withData,
} from '../tools/types';
import {
    AttachTarget, attachEnd, boundsOf, boundsOfAll, applyFrame, centerOf, connectionPoint, findAttachTarget, frameOf, hitTest, insideBounds,
    lineEnds, objectsWithin, resizeFrame, resizeMode, rotatePoint, snapAngle, translate, withLineEnds,
} from '../objects/geometry';
import { cloneObjects, releaseEdges } from '../objects/clipboard';
import { newEdge, newShape, newStroke } from '../objects/create';
import { expandToGroups } from '../objects/groups';
import { hitHandle, resizeCursor, selectionHandles } from '../objects/handles';
import { topZ } from '../objects/order';
import { SnapGuide, snapMove, snapTargets } from '../objects/snapping';
import { Style } from '../objects/style';
import { useScene } from './useScene';

/** One pointer event, from a mouse or a finger. `client` is in page pixels. */
export interface PointerInfo {
    client: Point;
    shift: boolean;
    alt: boolean;
    ctrl: boolean;
    touch: boolean;
}

type Gesture =
    | { kind: 'pan'; last: Point }
    | { kind: 'marquee'; start: Point; keep: string[] }
    | { kind: 'move'; start: Point; objects: SceneObject[]; copies: boolean; moved: boolean; box: Bounds | null; targets: Bounds[]; clicked: string[] | null }
    | { kind: 'resize'; handle: ResizeHandle; grab: Point; objects: SceneObject[] }
    | { kind: 'rotate'; object: SceneObject }
    | { kind: 'end'; object: EdgeObject | ShapeObject; end: 'start' | 'end' }
    | { kind: 'draw'; object: EdgeObject | ShapeObject; start: Point }
    | { kind: 'pen'; object: StrokeObject; points: Point[] }
    | { kind: 'erase'; last: Point; ids: Set<string> };

interface UseGesturesOptions {
    board: ReturnType<typeof useScene>;
    viewportRef: { current: Viewport };
    panBy: (dx: number, dy: number) => void;
    toBoard: (client: Point) => Point;
    /** The part of the board on screen. */
    visibleArea: () => Bounds;
    tool: Tool;
    style: Style;
    selectedIds: string[];
    setSelectedIds: (ids: string[]) => void;
    /** Whether dragged objects line up with others (Ctrl turns it around for one drag). */
    snapping: boolean;
    /** Called with the new object's id once a shape or an arrow has been drawn. */
    onDrawn: (id: string) => void;
}

const NO_IDS: Set<string> = new Set();
const DRAG_THRESHOLD = 3;
const ATTACH_REACH = 24;
const NOTE_MIN_WIDTH = 200;

const boxOf = (a: Point, b: Point): Bounds => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), width: Math.abs(a.x - b.x), height: Math.abs(a.y - b.y) });

/**
 * What pressing, dragging and releasing on the board does with each tool. Every
 * step is worked out from the objects as they were when the gesture began, so
 * it can be cancelled at any time and never drifts.
 */
export const useGestures = (options: UseGesturesOptions) => {
    // Handlers read the options of the latest render: a gesture outlives many of them
    const opts = useRef(options);
    opts.current = options;

    const gesture = useRef<Gesture | null>(null);
    const [active, setActive] = useState<Gesture['kind'] | null>(null);
    const [marquee, setMarquee] = useState<Bounds | null>(null);
    const [guides, setGuides] = useState<SnapGuide[]>([]);
    const [attach, setAttach] = useState<AttachTarget | null>(null);
    const [erasingIds, setErasingIds] = useState(NO_IDS);
    const [hoverCursor, setHoverCursor] = useState<string | null>(null);

    const start = (g: Gesture) => {
        gesture.current = g;
        setActive(g.kind);
    };

    const stop = () => {
        gesture.current = null;
        setActive(null);
        setMarquee(null);
        setGuides([]);
        setAttach(null);
        setErasingIds(NO_IDS);
    };

    const startPan = useCallback((client: Point) => start({ kind: 'pan', last: client }), []);

    const handleAt = (p: Point, info: Pick<PointerInfo, 'touch'>) => {
        const { board, viewportRef, selectedIds } = opts.current;
        const scene = board.sceneRef.current;
        if (selectedIds.some(id => scene.get(id)?.data.locked)) return null;
        const zoom = viewportRef.current.zoom;
        const handles = selectionHandles(selectedIds, scene, zoom);
        let reach = info.touch ? 18 : 8;
        // On something small, leave its middle for moving it
        const f = handles.frame;
        if (f && insideBounds(rotatePoint(p, centerOf(f), -f.angle), f)) {
            reach = Math.min(reach, Math.max(4, (Math.min(f.width, f.height) * zoom) / 4));
        }
        return hitHandle(p, handles, zoom, reach);
    };

    const startMove = (p: Point, ids: string[], info: PointerInfo, clicked: string[] | null) => {
        const { board, visibleArea } = opts.current;
        const scene = board.sceneRef.current;
        let objects = ids.map(id => scene.get(id)).filter((o): o is SceneObject => !!o && !o.data.locked);
        const copies = info.alt;
        if (copies) objects = cloneObjects(objects, scene, { by: { x: 0, y: 0 } });
        const moving = new Set(objects.map(o => o.id));
        const solid = objects.filter(o => o.type !== 'whiteboard_edge');
        start({
            kind: 'move', start: p, objects, copies, moved: false, clicked,
            box: boundsOfAll(solid), targets: snapTargets(scene, moving, visibleArea()),
        });
    };

    const beginSelect = (p: Point, info: PointerInfo) => {
        const { board, viewportRef, selectedIds, setSelectedIds, style } = opts.current;
        const scene = board.sceneRef.current;
        const zoom = viewportRef.current.zoom;

        const hit = info.shift ? null : handleAt(p, info);
        if (hit) {
            const objects = selectedIds.map(id => scene.get(id)).filter((o): o is SceneObject => !!o);
            const o = objects[0];
            if (hit.kind === 'end') return start({ kind: 'end', object: o as EdgeObject | ShapeObject, end: hit.end });
            if (hit.kind === 'rotate') return start({ kind: 'rotate', object: o });
            if (hit.kind === 'connect') {
                const edge = newEdge(p, style, topZ(scene));
                const position = connectionPoint(o, hit.side)!;
                const target = { objectId: o.id, side: hit.side, position };
                return start({ kind: 'draw', object: attachEnd(edge, 'start', p, target, scene), start: p });
            }
            const f = objects.length === 1 ? frameOf(o) : boundsOfAll(objects);
            if (!f) return;
            const frame = { angle: 0, ...f };
            const corner = rotatePoint({
                x: frame.x + ((hit.handle.sx + 1) / 2) * frame.width,
                y: frame.y + ((hit.handle.sy + 1) / 2) * frame.height,
            }, centerOf(frame), frame.angle);
            return start({ kind: 'resize', handle: hit.handle, objects, grab: { x: p.x - corner.x, y: p.y - corner.y } });
        }

        const o = hitTest(p, scene, (info.touch ? 10 : 5) / zoom);
        if (o) {
            const members = expandToGroups([o.id], scene);
            const selected = selectedIds.includes(o.id);
            if (info.shift) {
                if (selected) return setSelectedIds(selectedIds.filter(id => !members.includes(id)));
                const next = [...new Set([...selectedIds, ...members])];
                setSelectedIds(next);
                return startMove(p, next, info, null);
            }
            if (selected) return startMove(p, selectedIds, info, selectedIds.length > members.length ? members : null);
            setSelectedIds(members);
            return startMove(p, members, info, null);
        }

        // Between the objects of a selection: still move all of it
        const all = selectedIds.length > 1 && boundsOfAll(selectedIds.map(id => scene.get(id)).filter((x): x is SceneObject => !!x));
        if (all && !info.shift && insideBounds(p, all)) return startMove(p, selectedIds, info, []);

        if (!info.shift) setSelectedIds([]);
        start({ kind: 'marquee', start: p, keep: info.shift ? selectedIds : [] });
    };

    const begin = (info: PointerInfo) => {
        const { board, viewportRef, toBoard, tool, style } = opts.current;
        const p = toBoard(info.client);
        const scene = board.sceneRef.current;
        if (tool === 'select') beginSelect(p, info);
        else if (tool === 'pen') {
            const object = newStroke(p, style, topZ(scene));
            start({ kind: 'pen', object, points: [p] });
            board.preview([object]);
        } else if (tool === 'eraser') {
            start({ kind: 'erase', last: p, ids: new Set() });
            step(info);
        } else if (isShapeTool(tool)) start({ kind: 'draw', object: newShape(tool, p, style, topZ(scene)), start: p });
        else if (tool === 'edge') {
            const edge = newEdge(p, style, topZ(scene));
            const target = info.ctrl ? null : findAttachTarget(p, scene, null, ATTACH_REACH / viewportRef.current.zoom);
            start({ kind: 'draw', object: target ? attachEnd(edge, 'start', p, target, scene) : edge, start: p });
        }
    };

    /** Moves one end of an arrow or a line to the pointer. */
    const pullEnd = (o: EdgeObject | ShapeObject, end: 'start' | 'end', p: Point, info: PointerInfo) => {
        const { board, viewportRef } = opts.current;
        const scene = board.sceneRef.current;
        const ends = lineEnds(o);
        const other = end === 'start' ? ends.end : ends.start;
        const straight = info.shift ? snapAngle(other, p) : p;
        if (o.type !== 'whiteboard_edge') {
            return end === 'start' ? withLineEnds(o, straight, ends.end) : withLineEnds(o, ends.start, straight);
        }
        const otherId = end === 'start' ? o.data.endObjectId : o.data.startObjectId;
        const target = info.ctrl ? null : findAttachTarget(p, scene, otherId, ATTACH_REACH / viewportRef.current.zoom);
        setAttach(target);
        return attachEnd(o, end, straight, target, scene);
    };

    const step = (info: PointerInfo) => {
        const g = gesture.current;
        if (!g) return;
        const { board, viewportRef, panBy, toBoard, setSelectedIds, snapping } = opts.current;
        const zoom = viewportRef.current.zoom;
        const scene = board.sceneRef.current;
        if (g.kind === 'pan') {
            panBy(info.client.x - g.last.x, info.client.y - g.last.y);
            g.last = info.client;
            return;
        }
        const p = toBoard(info.client);
        switch (g.kind) {
            case 'marquee': {
                const box = boxOf(g.start, p);
                setMarquee(box);
                setSelectedIds([...new Set([...g.keep, ...expandToGroups(objectsWithin(box, scene), scene)])]);
                return;
            }
            case 'move': {
                let dx = p.x - g.start.x;
                let dy = p.y - g.start.y;
                if (!g.moved) {
                    if (Math.hypot(dx, dy) * zoom < DRAG_THRESHOLD) return;
                    g.moved = true;
                    if (g.copies) setSelectedIds(g.objects.map(o => o.id));
                }
                if (info.shift) {
                    if (Math.abs(dx) > Math.abs(dy)) dy = 0;
                    else dx = 0;
                }
                let lines: SnapGuide[] = [];
                if (g.box && snapping !== info.ctrl) {
                    const snap = snapMove({ ...g.box, x: g.box.x + dx, y: g.box.y + dy }, g.targets, 6 / zoom);
                    if (!info.shift || dx !== 0) dx += snap.dx;
                    if (!info.shift || dy !== 0) dy += snap.dy;
                    lines = info.shift ? [] : snap.guides;
                }
                setGuides(lines);
                const ids = new Set(g.objects.map(o => o.id));
                board.previewMoved(g.objects.map(o => {
                    const next = translate(o, dx, dy);
                    if (next.type !== 'whiteboard_edge') return next;
                    // Pulled away by itself, an arrow lets go of what it was attached to.
                    // The side is kept, because it still shapes an elbow.
                    const { startObjectId: s, endObjectId: e } = next.data;
                    return withData(next, { startObjectId: s && ids.has(s) ? s : null, endObjectId: e && ids.has(e) ? e : null });
                }));
                return;
            }
            case 'resize': {
                const target = { x: p.x - g.grab.x, y: p.y - g.grab.y };
                if (g.objects.length === 1) {
                    const o = g.objects[0];
                    const mode = resizeMode(o);
                    const handle = mode === 'width' ? { ...g.handle, sy: 0 as const } : g.handle;
                    const to = resizeFrame(frameOf(o)!, handle, target, {
                        keepRatio: mode === 'ratio' ? o.type === 'whiteboard_text' || !info.shift : mode === 'free' && info.shift,
                        fromCenter: info.alt,
                        minWidth: mode === 'width' ? NOTE_MIN_WIDTH : undefined,
                    });
                    board.previewMoved([applyFrame(o, to)]);
                    return;
                }
                const from = boundsOfAll(g.objects)!;
                const to = resizeFrame({ ...from, angle: 0 }, g.handle, target, { keepRatio: true, fromCenter: info.alt });
                const k = from.width > 0 ? to.width / from.width : to.height / from.height;
                board.previewMoved(g.objects.map(o => {
                    const f = frameOf(o)!;
                    return applyFrame(o, { x: to.x + (f.x - from.x) * k, y: to.y + (f.y - from.y) * k, width: f.width * k, height: f.height * k });
                }));
                return;
            }
            case 'rotate': {
                const c = centerOf(frameOf(g.object)!);
                let angle = Math.atan2(p.y - c.y, p.x - c.x) + Math.PI / 2;
                const quarter = Math.round(angle / (Math.PI / 2)) * (Math.PI / 2);
                if (info.shift) angle = Math.round(angle / (Math.PI / 12)) * (Math.PI / 12);
                else if (Math.abs(angle - quarter) < 0.04) angle = quarter;
                angle = ((angle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
                board.previewMoved([withData(g.object, { angle })]);
                return;
            }
            case 'end':
                board.preview([pullEnd(g.object, g.end, p, info)]);
                return;
            case 'draw': {
                if (g.object.type === 'whiteboard_edge' || g.object.data.type === 'line') {
                    board.preview([pullEnd(g.object, 'end', p, info)]);
                    return;
                }
                let w = p.x - g.start.x;
                let h = p.y - g.start.y;
                if (info.shift) {
                    const size = Math.max(Math.abs(w), Math.abs(h));
                    w = Math.sign(w || 1) * size;
                    h = Math.sign(h || 1) * size;
                }
                const a = info.alt ? { x: g.start.x - w, y: g.start.y - h } : g.start;
                const { x, y, width, height } = boxOf(a, { x: g.start.x + w, y: g.start.y + h });
                board.preview([withData(g.object, { position: { x, y }, dimensions: { width, height } })]);
                return;
            }
            case 'pen': {
                const last = g.points[g.points.length - 1];
                if (Math.hypot(p.x - last.x, p.y - last.y) * zoom < 1) return;
                const round = (n: number) => Math.round(n * 100) / 100;
                g.points.push({ x: round(p.x), y: round(p.y) });
                board.preview([withData(g.object, { points: [...g.points] })]);
                return;
            }
            case 'erase': {
                // Test along the way too: a fast swipe skips over thin lines
                const steps = Math.max(1, Math.ceil((Math.hypot(p.x - g.last.x, p.y - g.last.y) * zoom) / 5));
                const before = g.ids.size;
                for (let i = 1; i <= steps; i++) {
                    const q = { x: g.last.x + ((p.x - g.last.x) * i) / steps, y: g.last.y + ((p.y - g.last.y) * i) / steps };
                    const o = hitTest(q, scene, 5 / zoom, { skip: g.ids });
                    if (o) expandToGroups([o.id], scene).forEach(id => g.ids.add(id));
                }
                g.last = p;
                if (g.ids.size !== before) setErasingIds(new Set(g.ids));
            }
        }
    };

    const cancel = useCallback(() => {
        const g = gesture.current;
        if (!g) return;
        stop();
        if (g.kind === 'pan') return;
        const { board, setSelectedIds } = opts.current;
        board.preview([]);
        if (g.kind === 'move' && g.copies) setSelectedIds([]);
    }, []);

    const end = () => {
        const g = gesture.current;
        if (!g) return;
        stop();
        const { board, viewportRef, setSelectedIds, onDrawn } = opts.current;
        const scene = board.sceneRef.current;
        const zoom = viewportRef.current.zoom;
        const latest = (o: SceneObject) => scene.get(o.id);
        switch (g.kind) {
            case 'pan':
            case 'marquee':
                return;
            case 'erase': {
                const ids = [...g.ids].filter(id => !scene.get(id)?.data.locked);
                board.commit({ set: releaseEdges(new Set(ids), scene), remove: ids });
                return;
            }
            case 'pen':
                board.commit({ set: [withData(g.object, { points: g.points })] });
                return;
            case 'draw': {
                const o = latest(g.object);
                const { width, height } = (o && (o.type === 'whiteboard_edge' ? boxOf(o.data.startPoint, o.data.endPoint) : boundsOf(o))) ?? { width: 0, height: 0 };
                if (!o || Math.hypot(width, height) * zoom < DRAG_THRESHOLD * 2) {
                    board.preview([]);
                    return;
                }
                board.commit({ set: [o] });
                onDrawn(o.id);
                return;
            }
            case 'move':
                if (!g.moved) {
                    // A click on part of a selection picks just that part
                    if (g.clicked) setSelectedIds(g.clicked);
                    board.preview([]);
                    return;
                }
                if (g.copies) {
                    board.commit({ set: g.objects.map(o => latest(o) ?? o) });
                    return;
                }
                break;
        }
        const originals = g.kind === 'move' || g.kind === 'resize' ? g.objects : [g.object];
        const changed = originals.map(latest).filter((o, i): o is SceneObject => !!o && o !== originals[i]);
        if (changed.length > 0) board.commitMoved(changed);
        else board.preview([]);
    };

    /** Sets the cursor for what a press here would do. */
    const hover = (info: PointerInfo) => {
        const { board, viewportRef, toBoard, tool, selectedIds } = opts.current;
        if (tool !== 'select') {
            if (tool === 'edge' && !info.ctrl) {
                setAttach(findAttachTarget(toBoard(info.client), board.sceneRef.current, null, ATTACH_REACH / viewportRef.current.zoom));
            }
            return setHoverCursor(null);
        }
        const p = toBoard(info.client);
        const scene = board.sceneRef.current;
        const hit = handleAt(p, info);
        if (hit) {
            const angle = selectedIds.length === 1 ? frameOf(scene.get(selectedIds[0])!)?.angle : 0;
            return setHoverCursor(hit.kind === 'resize' ? resizeCursor(hit.handle, angle) : hit.kind === 'rotate' ? 'grab' : 'crosshair');
        }
        setHoverCursor(hitTest(p, scene, 5 / viewportRef.current.zoom) ? 'move' : null);
    };

    const clearHover = useCallback(() => {
        setHoverCursor(null);
        if (!gesture.current) setAttach(null);
    }, []);

    return { active, marquee, guides, attach, erasingIds, hoverCursor, startPan, begin, step, end, cancel, hover, clearHover, isActive: () => !!gesture.current };
};
