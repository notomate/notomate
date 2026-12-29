import {
    WhiteboardShapeData, WhiteboardStrokeData, WhiteboardTextStyle, WhiteboardEdgeData, ConnectionPointType,
} from '../../../../types/view';
import { Bounds, EdgeObject, Frame, Point, ResizeHandle, Scene, SceneObject, ShapeObject, withData } from '../tools/types';
import { SHAPE_TEXT_SIZE, TEXT_LINE_HEIGHT, VIEW_REF_SIZE } from '../ui';
import { distanceToEdge, distToSegment, edgeMidpoint, getEdgePolyline } from './edgeGeometry';
import { sortScene } from './order';

export const NOTE_WIDTH = 768;
const NOTE_HEIGHT = 200;

// --- Text measuring ---

let measureCtx: CanvasRenderingContext2D | null = null;

export const cssFont = (s: WhiteboardTextStyle, fontSize = s.fontSize) =>
    `${s.fontStyle || 'normal'} ${s.fontWeight || 'normal'} ${fontSize}px ${s.fontFamily || 'sans-serif'}`;

export const measureText = (text: string, font: string): number => {
    measureCtx ??= document.createElement('canvas').getContext('2d');
    if (!measureCtx) return text.length * 10;
    measureCtx.font = font;
    return measureCtx.measureText(text).width;
};

/** A text object's position is the baseline of its first line; this is how far above it the box starts. */
export const textTop = (fontSize: number) => fontSize * (1 + (TEXT_LINE_HEIGHT - 1) / 2);

// --- Vectors ---

export const rotatePoint = (p: Point, c: Point, angle: number): Point => {
    if (!angle) return p;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const dx = p.x - c.x;
    const dy = p.y - c.y;
    return { x: c.x + dx * cos - dy * sin, y: c.y + dx * sin + dy * cos };
};

export const centerOf = (b: Bounds): Point => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 });

export const boundsOfPoints = (pts: Point[]): Bounds => {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const p of pts) {
        if (p.x < minX) minX = p.x;
        if (p.x > maxX) maxX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.y > maxY) maxY = p.y;
    }
    return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
};

export const unionBounds = (list: Bounds[]): Bounds | null =>
    list.length === 0 ? null : boundsOfPoints(list.flatMap(b => [{ x: b.x, y: b.y }, { x: b.x + b.width, y: b.y + b.height }]));

/** `to`, moved so the segment from `from` lies on a multiple of 15 degrees. */
export const snapAngle = (from: Point, to: Point): Point => {
    const step = Math.PI / 12;
    const angle = Math.round(Math.atan2(to.y - from.y, to.x - from.x) / step) * step;
    const len = Math.hypot(to.x - from.x, to.y - from.y);
    return { x: from.x + Math.cos(angle) * len, y: from.y + Math.sin(angle) * len };
};

// --- Frames ---

const isFinitePoint = (p: Point | undefined | null): p is Point => !!p && Number.isFinite(p.x) && Number.isFinite(p.y);

export const strokePoints = (d: WhiteboardStrokeData): Point[] => (d.points ?? []).filter(isFinitePoint);

export const isLine = (o: SceneObject | undefined): o is ShapeObject => o?.type === 'shape' && o.data.type === 'line';

/** Arrows and lines: edited by their two ends instead of a box. */
export const isLinear = (o: SceneObject | undefined): o is ShapeObject | EdgeObject => o?.type === 'whiteboard_edge' || isLine(o);

export const lineEnds = (o: ShapeObject | EdgeObject): { start: Point; end: Point } => {
    if (o.type === 'whiteboard_edge') return { start: o.data.startPoint, end: o.data.endPoint };
    const { position: p, dimensions: s } = o.data;
    return { start: p, end: { x: p.x + s.width, y: p.y + s.height } };
};

const shapeFrame = (d: WhiteboardShapeData): Bounds => {
    if (d.type === 'circle') {
        const r = Math.hypot(d.dimensions.width, d.dimensions.height);
        return { x: d.position.x - r, y: d.position.y - r, width: r * 2, height: r * 2 };
    }
    // Shapes drawn up or left by older versions have negative dimensions
    const { width, height } = d.dimensions;
    return {
        x: Math.min(d.position.x, d.position.x + width),
        y: Math.min(d.position.y, d.position.y + height),
        width: Math.abs(width),
        height: Math.abs(height),
    };
};

const computeFrame = (o: SceneObject): Frame | null => {
    const angle = o.data.angle ?? 0;
    switch (o.type) {
        case 'stroke': {
            const pts = strokePoints(o.data);
            return pts.length ? { ...boundsOfPoints(pts), angle } : null;
        }
        case 'whiteboard_edge': {
            if (!isFinitePoint(o.data.startPoint) || !isFinitePoint(o.data.endPoint)) return null;
            return { ...boundsOfPoints(getEdgePolyline(o.data)), angle: 0 };
        }
    }
    if (!isFinitePoint(o.data.position)) return null;
    const { x, y } = o.data.position;
    switch (o.type) {
        case 'shape':
            return o.data.dimensions ? { ...shapeFrame(o.data), angle: o.data.type === 'line' ? 0 : angle } : null;
        case 'image':
            return o.data.dimensions ? { x, y, ...o.data.dimensions, angle } : null;
        case 'whiteboard_text': {
            const fontSize = o.data.fontSize || 16;
            const lines = (o.data.text || ' ').split('\n');
            const font = cssFont(o.data, fontSize);
            return {
                x,
                y: y - textTop(fontSize),
                width: Math.max(4, ...lines.map(l => measureText(l, font))),
                height: lines.length * fontSize * TEXT_LINE_HEIGHT,
                angle,
            };
        }
        case 'whiteboard_note':
            return { x, y, width: o.data.width || NOTE_WIDTH, height: o.data.height || NOTE_HEIGHT, angle: 0 };
        case 'whiteboard_view':
            return { x, y, width: o.data.width || VIEW_REF_SIZE.width, height: o.data.height || VIEW_REF_SIZE.height, angle: 0 };
        default:
            return null;
    }
};

// Objects are never changed in place, so a frame holds for as long as its data
const frames = new WeakMap<object, Frame | null>();

export const frameOf = (o: SceneObject): Frame | null => {
    let f = frames.get(o.data);
    if (f === undefined) {
        f = computeFrame(o);
        frames.set(o.data, f);
    }
    return f;
};

export const frameCorners = (f: Frame): Point[] => {
    const c = centerOf(f);
    return [
        { x: f.x, y: f.y },
        { x: f.x + f.width, y: f.y },
        { x: f.x + f.width, y: f.y + f.height },
        { x: f.x, y: f.y + f.height },
    ].map(p => rotatePoint(p, c, f.angle));
};

/** The upright box around the object as drawn. */
export const boundsOf = (o: SceneObject): Bounds | null => {
    const f = frameOf(o);
    if (!f) return null;
    return f.angle ? boundsOfPoints(frameCorners(f)) : f;
};

export const boundsOfAll = (objects: Iterable<SceneObject>): Bounds | null =>
    unionBounds([...objects].map(boundsOf).filter((b): b is Bounds => !!b));

/** Notes and embedded views always stay upright; arrows and lines turn by moving their ends. */
export const isRotatable = (o: SceneObject) => !isLinear(o) && o.type !== 'whiteboard_note' && o.type !== 'whiteboard_view';

// --- Moving and resizing ---

const shift = (p: Point, dx: number, dy: number): Point => ({ x: p.x + dx, y: p.y + dy });

export const translate = <T extends SceneObject>(o: T, dx: number, dy: number): T => {
    if (dx === 0 && dy === 0) return o;
    if (o.type === 'stroke') {
        return { ...o, data: { ...o.data, points: strokePoints(o.data).map(p => shift(p, dx, dy)) } };
    }
    if (o.type === 'whiteboard_edge') {
        return { ...o, data: { ...o.data, startPoint: shift(o.data.startPoint, dx, dy), endPoint: shift(o.data.endPoint, dx, dy) } };
    }
    return { ...o, data: { ...o.data, position: shift(o.data.position, dx, dy) } };
};

/** The object stretched from the frame it has now to another one. */
export const applyFrame = (o: SceneObject, to: Bounds): SceneObject => {
    const from = frameOf(o);
    if (!from) return o;
    const kx = from.width > 0 ? to.width / from.width : 1;
    const ky = from.height > 0 ? to.height / from.height : 1;
    const map = (p: Point): Point => ({ x: to.x + (p.x - from.x) * kx, y: to.y + (p.y - from.y) * ky });
    const position = { x: to.x, y: to.y };
    const dimensions = { width: to.width, height: to.height };
    switch (o.type) {
        case 'stroke':
            return withData(o, { points: strokePoints(o.data).map(map) });
        case 'shape': {
            if (o.data.type === 'line') {
                const { start, end } = lineEnds(o);
                return withLineEnds(o, map(start), map(end));
            }
            return withData(o, { type: o.data.type === 'circle' ? 'ellipse' : o.data.type, position, dimensions });
        }
        case 'image':
            return withData(o, { position, dimensions });
        case 'whiteboard_text': {
            const fontSize = Math.max(4, Math.round((o.data.fontSize || 16) * ky * 100) / 100);
            return withData(o, { fontSize, position: { x: to.x, y: to.y + textTop(fontSize) } });
        }
        case 'whiteboard_note':
            // Its height follows from its content
            return withData(o, { position, width: to.width });
        case 'whiteboard_view':
            return withData(o, { position, ...dimensions });
        case 'whiteboard_edge':
            return withData(o, { startPoint: map(o.data.startPoint), endPoint: map(o.data.endPoint) });
    }
};

export const withLineEnds = <T extends ShapeObject | EdgeObject>(o: T, start: Point, end: Point): T => {
    if (o.type === 'whiteboard_edge') return { ...o, data: { ...o.data, startPoint: start, endPoint: end } };
    return { ...o, data: { ...o.data, position: start, dimensions: { width: end.x - start.x, height: end.y - start.y } } };
};

/** What a resize handle may do to an object. */
export const resizeMode = (o: SceneObject): 'free' | 'ratio' | 'width' =>
    o.type === 'whiteboard_note' ? 'width' : o.type === 'whiteboard_text' || o.type === 'image' ? 'ratio' : 'free';

const MIN_SIZE = 8;

/**
 * The frame after pulling a handle to `pointer`. The opposite side stays where
 * it is on screen, also when the frame is rotated; with `fromCenter` the centre does.
 */
export const resizeFrame = (
    f: Frame, h: ResizeHandle, pointer: Point,
    opts: { keepRatio: boolean; fromCenter: boolean; minWidth?: number },
): Frame => {
    const c = centerOf(f);
    const p = rotatePoint(pointer, c, -f.angle);
    const grow = opts.fromCenter ? 2 : 1;
    const minW = opts.minWidth ?? MIN_SIZE;
    // Distance from the fixed side (or the centre) to the pointer
    const fixedX = opts.fromCenter ? c.x : h.sx > 0 ? f.x : f.x + f.width;
    const fixedY = opts.fromCenter ? c.y : h.sy > 0 ? f.y : f.y + f.height;
    let width = h.sx === 0 ? f.width : Math.max(minW, (p.x - fixedX) * h.sx * grow);
    let height = h.sy === 0 ? f.height : Math.max(MIN_SIZE, (p.y - fixedY) * h.sy * grow);

    if (opts.keepRatio && f.width > 0 && f.height > 0) {
        const kx = width / f.width;
        const ky = height / f.height;
        const min = Math.max(minW / f.width, MIN_SIZE / f.height);
        const k = Math.max(Math.min(1, min), h.sx === 0 ? ky : h.sy === 0 ? kx : Math.max(kx, ky));
        width = f.width * k;
        height = f.height * k;
    }

    // The new centre in the frame's own axes, then turned back
    const local = opts.fromCenter ? c : {
        x: c.x + (h.sx * (width - f.width)) / 2,
        y: c.y + (h.sy * (height - f.height)) / 2,
    };
    const center = rotatePoint(local, c, f.angle);
    return { x: center.x - width / 2, y: center.y - height / 2, width, height, angle: f.angle };
};

// --- Arrows attached to objects ---

const SIDES: ConnectionPointType[] = ['top', 'right', 'bottom', 'left'];

/** Lines and arrows have no sides to attach to. */
export const isAttachable = (o: SceneObject) => !isLinear(o);

export const connectionPoint = (o: SceneObject, side: ConnectionPointType, gap = 0): Point | null => {
    const f = frameOf(o);
    if (!f) return null;
    const c = centerOf(f);
    const p = {
        top: { x: c.x, y: f.y - gap },
        bottom: { x: c.x, y: f.y + f.height + gap },
        left: { x: f.x - gap, y: c.y },
        right: { x: f.x + f.width + gap, y: c.y },
    }[side];
    return rotatePoint(p, c, f.angle);
};

/** The side of the screen a connection point faces once its object is rotated. */
const facing = (o: SceneObject, side: ConnectionPointType): ConnectionPointType | undefined => {
    const angle = frameOf(o)?.angle ?? 0;
    if (!angle) return undefined;
    const turns = Math.round(angle / (Math.PI / 2));
    return SIDES[(((SIDES.indexOf(side) + turns) % 4) + 4) % 4];
};

export interface AttachTarget {
    objectId: string;
    side: ConnectionPointType;
    position: Point;
}

/** Whether a point anywhere inside the object attaches to it; large empty outlines are treated as frames. */
const attachesInside = (o: SceneObject) => {
    if (o.type === 'stroke') return false;
    if (o.type !== 'shape' || o.data.filled) return true;
    const f = frameOf(o);
    return !!f && f.width * f.height < 400 * 300;
};

/** Where an arrow end dropped at `p` attaches, if anywhere. */
export const findAttachTarget = (p: Point, scene: Scene, excludeId: string | null, reach: number): AttachTarget | null => {
    let best: (AttachTarget & { dist: number }) | null = null;
    const near = (o: SceneObject) => {
        let found: (AttachTarget & { dist: number }) | null = null;
        for (const side of SIDES) {
            const position = connectionPoint(o, side);
            if (!position) continue;
            const dist = Math.hypot(p.x - position.x, p.y - position.y);
            if (!found || dist < found.dist) found = { objectId: o.id, side, position, dist };
        }
        return found;
    };
    for (const o of sortScene(scene).reverse()) {
        if (o.id === excludeId || !isAttachable(o)) continue;
        const f = frameOf(o);
        if (!f) continue;
        const candidate = near(o);
        if (!candidate) continue;
        if (candidate.dist <= reach) {
            if (!best || candidate.dist < best.dist) best = candidate;
        } else if (!best && attachesInside(o) && insideFrame(p, f)) {
            return candidate;
        }
    }
    return best;
};

/** The edge with one end put at a target, or left free at `p`. */
export const attachEnd = (edge: EdgeObject, end: 'start' | 'end', p: Point, target: AttachTarget | null, scene: Scene): EdgeObject => {
    const o = target ? scene.get(target.objectId) : undefined;
    const point = target?.position ?? p;
    const side = o && target ? facing(o, target.side) : undefined;
    const patch: Partial<WhiteboardEdgeData> = end === 'start'
        ? { startPoint: point, startObjectId: target?.objectId ?? null, startConnectionPoint: target?.side ?? null, startSide: side }
        : { endPoint: point, endObjectId: target?.objectId ?? null, endConnectionPoint: target?.side ?? null, endSide: side };
    return withData(edge, patch);
};

/** The arrows attached to any of the objects, with their ends moved to where those objects are in `scene`. */
export const followObjects = (ids: Iterable<string>, scene: Scene): EdgeObject[] => {
    const moved = new Set(ids);
    const out: EdgeObject[] = [];
    scene.forEach(e => {
        if (e.type !== 'whiteboard_edge') return;
        let next = e;
        for (const end of ['start', 'end'] as const) {
            const objectId = end === 'start' ? e.data.startObjectId : e.data.endObjectId;
            const side = end === 'start' ? e.data.startConnectionPoint : e.data.endConnectionPoint;
            if (!objectId || !side || !moved.has(objectId)) continue;
            const o = scene.get(objectId);
            const position = o && connectionPoint(o, side);
            if (position) next = attachEnd(next, end, position, { objectId, side, position }, scene);
        }
        const a = next.data, b = e.data;
        if (a.startPoint.x !== b.startPoint.x || a.startPoint.y !== b.startPoint.y ||
            a.endPoint.x !== b.endPoint.x || a.endPoint.y !== b.endPoint.y ||
            a.startSide !== b.startSide || a.endSide !== b.endSide) out.push(next);
    });
    return out;
};

// --- Hit testing ---

const insideFrame = (p: Point, f: Frame, pad = 0) => {
    const q = rotatePoint(p, centerOf(f), -f.angle);
    return q.x >= f.x - pad && q.x <= f.x + f.width + pad && q.y >= f.y - pad && q.y <= f.y + f.height + pad;
};

export const insideBounds = (p: Point, b: Bounds, pad = 0) => insideFrame(p, { ...b, angle: 0 }, pad);

/** 'solid' = on ink or an opaque part, 'inside' = within an empty outline, null = a miss. */
const hitKind = (o: SceneObject, p: Point, tolerance: number): 'solid' | 'inside' | null => {
    const f = frameOf(o);
    if (!f) return null;
    if (o.type === 'whiteboard_edge') {
        if (distanceToEdge(p, o.data) <= tolerance + (o.data.strokeWidth || 2) / 2) return 'solid';
        const label = edgeLabelBounds(o);
        return label && insideBounds(p, label) ? 'solid' : null;
    }
    if (o.type === 'shape' && o.data.type === 'line') {
        const { start, end } = lineEnds(o);
        return distToSegment(p, start, end) <= tolerance + (o.data.strokeWidth || 2) / 2 ? 'solid' : null;
    }
    if (!insideFrame(p, f, tolerance + 8)) return null;
    const q = rotatePoint(p, centerOf(f), -f.angle);
    if (o.type === 'stroke') {
        const pts = strokePoints(o.data);
        const reach = tolerance + (o.data.width || 2);
        if (pts.length === 1) return Math.hypot(q.x - pts[0].x, q.y - pts[0].y) <= reach ? 'solid' : null;
        for (let i = 1; i < pts.length; i++) if (distToSegment(q, pts[i - 1], pts[i]) <= reach) return 'solid';
        return null;
    }
    if (o.type !== 'shape') return insideFrame(p, f) ? 'solid' : null;

    // Closed shapes: how far the point is from the centre, 1 being the outline
    const c = centerOf(f);
    const rx = Math.max(1, f.width / 2);
    const ry = Math.max(1, f.height / 2);
    const nx = Math.abs(q.x - c.x) / rx;
    const ny = Math.abs(q.y - c.y) / ry;
    const reach = (tolerance + (o.data.strokeWidth || 2) / 2) / Math.min(rx, ry);
    const r = o.data.type === 'diamond' ? nx + ny : o.data.type === 'rectangle' ? Math.max(nx, ny) : Math.hypot(nx, ny);
    if (o.data.type === 'rectangle') {
        const dx = Math.abs(q.x - c.x) - rx;
        const dy = Math.abs(q.y - c.y) - ry;
        const pad = tolerance + (o.data.strokeWidth || 2) / 2;
        if (dx > pad || dy > pad) return null;
        if (dx >= -pad || dy >= -pad) return 'solid';
    } else {
        if (r > 1 + reach) return null;
        if (r >= 1 - reach) return 'solid';
    }
    return o.data.filled || o.data.text?.trim() ? 'solid' : 'inside';
};

/**
 * Topmost object at a point. An empty outline gives way to what shows through
 * it, unless that is something larger the outline itself sits on.
 */
export const hitTest = (p: Point, scene: Scene, tolerance: number, opts: { locked?: boolean; skip?: Set<string> } = {}): SceneObject | null => {
    let outline: SceneObject | null = null;
    for (const o of sortScene(scene).reverse()) {
        if ((o.data.locked && !opts.locked) || opts.skip?.has(o.id)) continue;
        const kind = hitKind(o, p, tolerance);
        if (kind === 'solid') {
            if (!outline) return o;
            const a = boundsOf(outline)!;
            const b = boundsOf(o)!;
            return !isLinear(o) && contains(b, a) ? outline : o;
        }
        if (kind === 'inside') {
            // Of nested outlines, take the smallest
            const area = (x: SceneObject) => { const b = boundsOf(x)!; return b.width * b.height; };
            if (!outline || area(o) < area(outline)) outline = o;
        }
    }
    return outline;
};

const contains = (outer: Bounds, inner: Bounds) =>
    inner.x >= outer.x && inner.y >= outer.y &&
    inner.x + inner.width <= outer.x + outer.width && inner.y + inner.height <= outer.y + outer.height;

/** Unlocked objects that lie entirely within the box. */
export const objectsWithin = (box: Bounds, scene: Scene): string[] => {
    const ids: string[] = [];
    scene.forEach(o => {
        const b = !o.data.locked && boundsOf(o);
        if (b && contains(box, b)) ids.push(o.id);
    });
    return ids;
};

// --- Arrow labels ---

export const edgeLabelBounds = (o: EdgeObject): Bounds | null => {
    const text = o.data.text?.trim();
    if (!text) return null;
    const fontSize = o.data.fontSize || SHAPE_TEXT_SIZE;
    const mid = edgeMidpoint(o.data);
    const lines = text.split('\n');
    const width = Math.max(...lines.map(l => measureText(l, `${fontSize}px sans-serif`))) + 12;
    const height = lines.length * fontSize * TEXT_LINE_HEIGHT + 4;
    return { x: mid.x - width / 2, y: mid.y - height / 2, width, height };
};
