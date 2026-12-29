import { Bounds, Scene, SceneObject } from '../tools/types';
import { boundsOfAll, translate, unionBounds } from './geometry';

export type Alignment = 'left' | 'centerX' | 'right' | 'top' | 'centerY' | 'bottom';
export type Axis = 'x' | 'y';

/** The selection as units that move together: each group, and each object outside a group. Attached arrows follow by themselves. */
const units = (ids: string[], scene: Scene): { objects: SceneObject[]; bounds: Bounds }[] => {
    const byKey = new Map<string, SceneObject[]>();
    ids.forEach(id => {
        const o = scene.get(id);
        if (!o || (o.type === 'whiteboard_edge' && (o.data.startObjectId || o.data.endObjectId))) return;
        const key = o.data.groupId ?? id;
        byKey.set(key, [...(byKey.get(key) ?? []), o]);
    });
    return [...byKey.values()].flatMap(objects => {
        const bounds = boundsOfAll(objects);
        return bounds ? [{ objects, bounds }] : [];
    });
};

/** How many things there are to line up. */
export const countUnits = (ids: string[], scene: Scene) => units(ids, scene).length;

export const align = (ids: string[], scene: Scene, how: Alignment): SceneObject[] => {
    const list = units(ids, scene);
    const all = unionBounds(list.map(u => u.bounds));
    if (!all || list.length < 2) return [];
    return list.flatMap(({ objects, bounds: b }) => {
        const dx = how === 'left' ? all.x - b.x
            : how === 'right' ? all.x + all.width - b.x - b.width
            : how === 'centerX' ? all.x + all.width / 2 - b.x - b.width / 2 : 0;
        const dy = how === 'top' ? all.y - b.y
            : how === 'bottom' ? all.y + all.height - b.y - b.height
            : how === 'centerY' ? all.y + all.height / 2 - b.y - b.height / 2 : 0;
        return objects.map(o => translate(o, dx, dy));
    });
};

/** Equal gaps between the outermost two. */
export const distribute = (ids: string[], scene: Scene, axis: Axis): SceneObject[] => {
    const size = axis === 'x' ? 'width' : 'height';
    const list = units(ids, scene).sort((a, b) => a.bounds[axis] - b.bounds[axis]);
    const all = unionBounds(list.map(u => u.bounds));
    if (!all || list.length < 3) return [];
    const gap = (all[size] - list.reduce((sum, u) => sum + u.bounds[size], 0)) / (list.length - 1);
    let at = all[axis];
    return list.flatMap(({ objects, bounds }) => {
        const d = at - bounds[axis];
        at += bounds[size] + gap;
        return objects.map(o => (axis === 'x' ? translate(o, d, 0) : translate(o, 0, d)));
    });
};
