import { Scene, SceneObject } from '../tools/types';

/** Objects without a stacking order of their own: shapes at the bottom, then text and notes, then arrows. */
const zOf = (o: SceneObject): number =>
    o.data.z ?? (o.type === 'whiteboard_edge' ? 2 : o.type.startsWith('whiteboard_') ? 1 : 0);

const sorted = new WeakMap<Scene, SceneObject[]>();

/** Objects from bottom to top. Returns a new array each time. */
export const sortScene = (scene: Scene): SceneObject[] => {
    let list = sorted.get(scene);
    if (!list) {
        const index = new Map([...scene.keys()].map((id, i) => [id, i]));
        list = [...scene.values()].sort((a, b) => {
            const dz = zOf(a) - zOf(b);
            if (dz !== 0) return dz;
            const explicitA = a.data.z !== undefined;
            const explicitB = b.data.z !== undefined;
            if (explicitA !== explicitB) return explicitA ? 1 : -1;
            // Two people adding at once can pick the same order: every client must break the tie alike
            return explicitA ? (a.id < b.id ? -1 : 1) : index.get(a.id)! - index.get(b.id)!;
        });
        sorted.set(scene, list);
    }
    return [...list];
};

/** The order that puts a new object above everything else. */
export const topZ = (scene: Scene): number => {
    let max = 2;
    scene.forEach(o => { max = Math.max(max, zOf(o)); });
    return Math.floor(max) + 1;
};

export type LayerMove = 'front' | 'forward' | 'backward' | 'back';

/** The objects whose order changes when `ids` move through the stack; they keep their order among themselves. */
export const reorder = (scene: Scene, ids: string[], move: LayerMove): SceneObject[] => {
    const list = sortScene(scene);
    const picked = new Set(ids);
    const moving = list.filter(o => picked.has(o.id));
    const rest = list.filter(o => !picked.has(o.id));
    if (moving.length === 0 || rest.length === 0) return [];

    // How many of the other objects end up below the moved ones
    let below: number;
    if (move === 'front') below = rest.length;
    else if (move === 'back') below = 0;
    else {
        const edge = move === 'forward' ? list.lastIndexOf(moving[moving.length - 1]) : list.indexOf(moving[0]);
        const under = list.slice(0, edge).filter(o => !picked.has(o.id)).length;
        below = move === 'forward' ? Math.min(rest.length, under + 1) : Math.max(0, under - 1);
    }
    const next = [...rest.slice(0, below), ...moving, ...rest.slice(below)];
    if (next.every((o, i) => o === list[i])) return [];

    const lo = below > 0 ? zOf(rest[below - 1]) : null;
    const hi = below < rest.length ? zOf(rest[below]) : null;
    const step = 1 / (moving.length + 1);
    const withZ = (o: SceneObject, z: number) => ({ ...o, data: { ...o.data, z } }) as SceneObject;
    if (hi === null) return moving.map((o, i) => withZ(o, Math.floor(lo!) + 1 + i));
    if (lo === null) return moving.map((o, i) => withZ(o, Math.ceil(hi) - moving.length + i));
    // Room between the neighbours, unless they share an order or it has been split too often
    if (hi - lo > 1e-6) return moving.map((o, i) => withZ(o, lo + (hi - lo) * step * (i + 1)));
    return next.map((o, i) => withZ(o, i)).filter((_, i) => next[i].data.z !== i);
};
