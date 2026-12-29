import { Bounds, Point, Scene } from '../tools/types';
import { boundsOf, isLinear } from './geometry';

/** A line shown while a dragged object is level with another one. */
export interface SnapGuide {
    from: Point;
    to: Point;
}

const xsOf = (b: Bounds) => [b.x, b.x + b.width / 2, b.x + b.width];
const ysOf = (b: Bounds) => [b.y, b.y + b.height / 2, b.y + b.height];

/** Boxes to line up with: every object in view that isn't being moved. */
export const snapTargets = (scene: Scene, moving: Set<string>, view: Bounds): Bounds[] => {
    const out: Bounds[] = [];
    scene.forEach(o => {
        if (moving.has(o.id) || isLinear(o) || o.type === 'stroke') return;
        const b = boundsOf(o);
        if (!b || b.x > view.x + view.width || b.x + b.width < view.x || b.y > view.y + view.height || b.y + b.height < view.y) return;
        out.push(b);
    });
    return out;
};

/** The small extra move that lines a box's edges or centre up with the nearest target. */
export const snapMove = (box: Bounds, targets: Bounds[], reach: number): { dx: number; dy: number; guides: SnapGuide[] } => {
    const nearest = (mine: number[], theirs: (b: Bounds) => number[]) => {
        let best: number | null = null;
        for (const t of targets) for (const v of theirs(t)) for (const m of mine) {
            const d = v - m;
            if (Math.abs(d) <= reach && (best === null || Math.abs(d) < Math.abs(best))) best = d;
        }
        return best ?? 0;
    };
    const dx = nearest(xsOf(box), xsOf);
    const dy = nearest(ysOf(box), ysOf);
    const moved = { ...box, x: box.x + dx, y: box.y + dy };

    const guides: SnapGuide[] = [];
    const same = (a: number, b: number) => Math.abs(a - b) < 0.01;
    for (const x of xsOf(moved)) {
        const hits = targets.filter(t => xsOf(t).some(v => same(v, x)));
        if (hits.length === 0) continue;
        const all = [moved, ...hits];
        guides.push({ from: { x, y: Math.min(...all.map(b => b.y)) }, to: { x, y: Math.max(...all.map(b => b.y + b.height)) } });
    }
    for (const y of ysOf(moved)) {
        const hits = targets.filter(t => ysOf(t).some(v => same(v, y)));
        if (hits.length === 0) continue;
        const all = [moved, ...hits];
        guides.push({ from: { x: Math.min(...all.map(b => b.x)), y }, to: { x: Math.max(...all.map(b => b.x + b.width)), y } });
    }
    return { dx, dy, guides };
};
