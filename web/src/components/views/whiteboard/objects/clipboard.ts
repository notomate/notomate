import { Point, Scene, SceneObject, generateId } from '../tools/types';
import { boundsOf, boundsOfAll, centerOf, translate } from './geometry';
import { sortScene, topZ } from './order';

const KIND = 'notomate/whiteboard';
const TYPES: SceneObject['type'][] = ['stroke', 'shape', 'image', 'whiteboard_text', 'whiteboard_note', 'whiteboard_view', 'whiteboard_edge'];

/** Objects in stacking order, as text for the clipboard. */
export const serialize = (ids: string[], scene: Scene): string => {
    const picked = new Set(ids);
    return JSON.stringify({ kind: KIND, objects: sortScene(scene).filter(o => picked.has(o.id)) });
};

/** Objects from clipboard text; null when it holds something else. The text can come from any page, so nothing in it is trusted. */
export const deserialize = (text: string): SceneObject[] | null => {
    if (!text.startsWith('{') || !text.includes(KIND)) return null;
    try {
        const parsed = JSON.parse(text) as { kind?: unknown; objects?: unknown };
        if (parsed.kind !== KIND || !Array.isArray(parsed.objects)) return null;
        return (parsed.objects as SceneObject[]).filter(o => {
            if (!o || typeof o.id !== 'string' || !TYPES.includes(o.type) || !o.data || typeof o.data !== 'object') return false;
            // Only files kept on this server: another address would tell its owner who opens the board
            if (o.type === 'image' && !(typeof o.data.src === 'string' && /^\/api\/[^\\]*$/.test(o.data.src))) return false;
            const b = boundsOf(o);
            return !!b && [b.x, b.y, b.width, b.height].every(Number.isFinite);
        });
    } catch {
        return null;
    }
};

/**
 * Copies with ids of their own, above everything else. Groups and arrows between
 * the copies are kept; an arrow to something that wasn't copied is let go.
 */
export const cloneObjects = (objects: SceneObject[], scene: Scene, place: { at: Point } | { by: Point }): SceneObject[] => {
    const ids = new Map(objects.map(o => [o.id, generateId()]));
    const groups = new Map<string, string>();
    const all = boundsOfAll(objects);
    const by = 'by' in place ? place.by : all ? { x: place.at.x - centerOf(all).x, y: place.at.y - centerOf(all).y } : { x: 0, y: 0 };
    const z = topZ(scene);
    return objects.map((o, i) => {
        const copy = translate(o, by.x, by.y);
        const data: Record<string, unknown> = { ...copy.data, z: z + i };
        delete data.locked;
        if (o.data.groupId) {
            if (!groups.has(o.data.groupId)) groups.set(o.data.groupId, generateId());
            data.groupId = groups.get(o.data.groupId);
        }
        if (o.type === 'whiteboard_edge') {
            data.startObjectId = (o.data.startObjectId && ids.get(o.data.startObjectId)) || null;
            data.endObjectId = (o.data.endObjectId && ids.get(o.data.endObjectId)) || null;
        }
        return { id: ids.get(o.id)!, type: o.type, name: o.name, data } as unknown as SceneObject;
    });
};

/** Changes needed so that nothing still points at objects that are going away. */
export const releaseEdges = (removed: Set<string>, scene: Scene): SceneObject[] => {
    const out: SceneObject[] = [];
    scene.forEach(o => {
        if (o.type !== 'whiteboard_edge' || removed.has(o.id)) return;
        const start = !!o.data.startObjectId && removed.has(o.data.startObjectId);
        const end = !!o.data.endObjectId && removed.has(o.data.endObjectId);
        if (!start && !end) return;
        out.push({ ...o, data: { ...o.data, ...(start ? { startObjectId: null } : {}), ...(end ? { endObjectId: null } : {}) } });
    });
    return out;
};

