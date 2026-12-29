import { ConnectionPointType } from '../../../../types/view';
import { Frame, Point, ResizeHandle, Scene, SceneObject } from '../tools/types';
import {
    boundsOfAll, centerOf, connectionPoint, frameOf, isAttachable, isLinear, isRotatable,
    lineEnds, resizeMode, rotatePoint,
} from './geometry';

/** Screen pixels between an object and its selection outline. */
export const OUTLINE_GAP = 5;
/** Screen pixels from the outline to the dots that start an arrow, and to the rotation handle. */
const CONNECT_GAP = 14;
const ROTATE_GAP = 34;

const CORNERS: ResizeHandle[] = [{ sx: -1, sy: -1 }, { sx: 1, sy: -1 }, { sx: 1, sy: 1 }, { sx: -1, sy: 1 }];
const SIDES: ResizeHandle[] = [{ sx: 0, sy: -1 }, { sx: 1, sy: 0 }, { sx: 0, sy: 1 }, { sx: -1, sy: 0 }];
const CONNECT_SIDES: ConnectionPointType[] = ['top', 'right', 'bottom', 'left'];

/** What can be grabbed around the current selection. Positions are in board units. */
export interface SelectionHandles {
    /** Outline of a single object or of the whole selection; null for a single arrow or line. */
    frame: Frame | null;
    corners: { handle: ResizeHandle; at: Point }[];
    sides: ResizeHandle[];
    rotate: Point | null;
    connect: { side: ConnectionPointType; at: Point }[];
    ends: { end: 'start' | 'end'; at: Point }[];
}

const NONE: SelectionHandles = { frame: null, corners: [], sides: [], rotate: null, connect: [], ends: [] };

const grow = (f: Frame, by: number): Frame => ({ x: f.x - by, y: f.y - by, width: f.width + by * 2, height: f.height + by * 2, angle: f.angle });

const pointOn = (f: Frame, h: ResizeHandle, dy = 0): Point =>
    rotatePoint({ x: f.x + ((h.sx + 1) / 2) * f.width, y: f.y + ((h.sy + 1) / 2) * f.height + dy }, centerOf(f), f.angle);

export const selectionHandles = (ids: string[], scene: Scene, zoom: number): SelectionHandles => {
    const objects = ids.map(id => scene.get(id)).filter((o): o is SceneObject => !!o);
    if (objects.length === 0) return NONE;
    if (objects.length > 1) {
        const b = boundsOfAll(objects);
        if (!b) return NONE;
        const frame = grow({ ...b, angle: 0 }, OUTLINE_GAP / zoom);
        return { ...NONE, frame, corners: CORNERS.map(handle => ({ handle, at: pointOn(frame, handle) })) };
    }
    const o = objects[0];
    if (isLinear(o)) {
        const { start, end } = lineEnds(o);
        return { ...NONE, ends: [{ end: 'start', at: start }, { end: 'end', at: end }] };
    }
    const f = frameOf(o);
    if (!f) return NONE;
    const frame = grow(f, OUTLINE_GAP / zoom);
    const mode = resizeMode(o);
    return {
        frame,
        corners: CORNERS.map(handle => ({ handle, at: pointOn(frame, handle) })),
        sides: mode === 'free' ? SIDES : mode === 'width' ? SIDES.filter(s => s.sx !== 0) : [],
        rotate: isRotatable(o) ? pointOn(frame, { sx: 0, sy: -1 }, -ROTATE_GAP / zoom) : null,
        connect: isAttachable(o)
            ? CONNECT_SIDES.map(side => ({ side, at: connectionPoint(o, side, (OUTLINE_GAP + CONNECT_GAP) / zoom)! }))
            : [],
        ends: [],
    };
};

export type HandleHit =
    | { kind: 'resize'; handle: ResizeHandle }
    | { kind: 'rotate' }
    | { kind: 'connect'; side: ConnectionPointType }
    | { kind: 'end'; end: 'start' | 'end' };

/** The handle under a point, if any. `reach` is in screen pixels. */
export const hitHandle = (p: Point, h: SelectionHandles, zoom: number, reach: number): HandleHit | null => {
    const near = (q: Point, r = reach) => Math.hypot(p.x - q.x, p.y - q.y) * zoom <= r;
    const nearest = <T extends { at: Point }>(list: T[]) => {
        const dist = (x: T) => Math.hypot(p.x - x.at.x, p.y - x.at.y);
        const best = list.reduce<T | null>((a, b) => (!a || dist(b) < dist(a) ? b : a), null);
        return best && near(best.at) ? best : null;
    };
    const end = nearest(h.ends);
    if (end) return { kind: 'end', end: end.end };
    const corner = nearest(h.corners);
    if (corner) return { kind: 'resize', handle: corner.handle };
    if (h.rotate && near(h.rotate)) return { kind: 'rotate' };
    const connect = nearest(h.connect);
    if (connect) return { kind: 'connect', side: connect.side };
    if (h.frame && h.sides.length > 0) {
        const f = h.frame;
        const q = rotatePoint(p, centerOf(f), -f.angle);
        const pad = Math.min(reach, 6) / zoom;
        const inX = q.x > f.x && q.x < f.x + f.width;
        const inY = q.y > f.y && q.y < f.y + f.height;
        const side = h.sides.find(s => s.sx !== 0
            ? inY && Math.abs(q.x - (s.sx > 0 ? f.x + f.width : f.x)) <= pad
            : inX && Math.abs(q.y - (s.sy > 0 ? f.y + f.height : f.y)) <= pad);
        if (side) return { kind: 'resize', handle: side };
    }
    return null;
};

/** Resize cursor for a handle, turned with the frame. */
export const resizeCursor = (h: ResizeHandle, angle = 0): string => {
    const cursors = ['ew-resize', 'nwse-resize', 'ns-resize', 'nesw-resize'];
    const turns = Math.round((Math.atan2(h.sy, h.sx) + angle) / (Math.PI / 4));
    return cursors[((turns % 4) + 4) % 4];
};
