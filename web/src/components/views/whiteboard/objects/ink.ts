import { getStroke } from 'perfect-freehand';
import rough from 'roughjs';
import { WhiteboardShapeData, WhiteboardStrokeData, WhiteboardStrokeStyle, WhiteboardEdgeData } from '../../../../types/view';
import { Bounds, Point } from '../tools/types';
import { rectCornerRadius } from '../ui';
import { getEdgeArrowAngles, getEdgePath } from './edgeGeometry';
import { strokePoints } from './geometry';

/** One SVG path. The screen and the exported file are both drawn from these. */
export interface InkPath {
    d: string;
    stroke?: string;
    strokeWidth?: number;
    fill?: string;
    dash?: string;
}

const generator = rough.generator();

/** A fixed number for each object, so its hand-drawn wobble is the same for everyone and every time. */
export const seedOf = (id: string): number => {
    let h = 7;
    for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
    return (Math.abs(h) % 2147483646) + 1;
};

/** Dash lengths that keep their gaps visible at any stroke width (line caps are round). */
export const dashArray = (style: WhiteboardStrokeStyle | undefined, width: number): string | undefined =>
    style === 'dashed' ? `${8 + width} ${6 + width * 1.5}` : style === 'dotted' ? `0.1 ${4 + width * 1.5}` : undefined;

// --- Closed shapes and lines ---

type ShapeInk = Pick<WhiteboardShapeData, 'color' | 'strokeWidth' | 'filled' | 'fillColor' | 'fillStyle' | 'strokeStyle' | 'roughness' | 'roundness'> & {
    kind: 'rectangle' | 'ellipse' | 'diamond';
    width: number;
    height: number;
    seed: number;
};

const r2 = (n: number) => Math.round(n * 100) / 100;

const outline = ({ kind, width: w, height: h, roundness }: ShapeInk): string => {
    if (kind === 'ellipse') {
        const rx = w / 2, ry = h / 2;
        return `M 0 ${ry} A ${rx} ${ry} 0 1 1 ${w} ${ry} A ${rx} ${ry} 0 1 1 0 ${ry} Z`;
    }
    const corners: Point[] = kind === 'diamond'
        ? [{ x: w / 2, y: 0 }, { x: w, y: h / 2 }, { x: w / 2, y: h }, { x: 0, y: h / 2 }]
        : [{ x: 0, y: 0 }, { x: w, y: 0 }, { x: w, y: h }, { x: 0, y: h }];
    const r = roundness === 'round' ? rectCornerRadius(w, h) : 0;
    if (r === 0) return `M ${corners.map(p => `${r2(p.x)} ${r2(p.y)}`).join(' L ')} Z`;
    const toward = (a: Point, b: Point) => {
        const k = r / Math.max(1, Math.hypot(b.x - a.x, b.y - a.y));
        return `${r2(a.x + (b.x - a.x) * k)} ${r2(a.y + (b.y - a.y) * k)}`;
    };
    return corners.map((c, i) => {
        const prev = corners[(i + 3) % 4];
        const next = corners[(i + 1) % 4];
        return `${i === 0 ? 'M' : 'L'} ${toward(c, prev)} Q ${r2(c.x)} ${r2(c.y)} ${toward(c, next)}`;
    }).join(' ') + ' Z';
};

/** A closed shape, drawn from (0, 0) to (width, height). */
export const shapeInk = (s: ShapeInk): InkPath[] => {
    const strokeWidth = s.strokeWidth || 2;
    const stroke = s.color || '#000000';
    const fill = s.filled ? s.fillColor || stroke : undefined;
    const d = outline(s);
    const dash = dashArray(s.strokeStyle, strokeWidth);
    const roughness = s.roughness ?? 0;
    const hatched = !!fill && !!s.fillStyle && s.fillStyle !== 'solid';
    if (!roughness && !hatched) return [{ d, stroke, strokeWidth, fill, dash }];

    // Small shapes would be scribbled over at full roughness
    const size = Math.min(s.width, s.height);
    const drawable = generator.path(d, {
        seed: s.seed,
        roughness: size < 40 ? roughness / 2 : roughness,
        stroke,
        strokeWidth,
        fill,
        fillStyle: s.fillStyle ?? 'solid',
        fillWeight: Math.max(1, strokeWidth / 2),
        hachureGap: Math.max(6, strokeWidth * 4),
        preserveVertices: roughness < 2,
        disableMultiStroke: !!dash,
    });
    return drawable.sets.map((set): InkPath => {
        const path = generator.opsToPath(set, 2);
        if (set.type === 'fillPath') return { d: path, fill };
        if (set.type === 'fillSketch') return { d: path, stroke: fill, strokeWidth: drawable.options.fillWeight };
        return { d: roughness ? path : d, stroke, strokeWidth, dash };
    });
};

/** Lines and the bodies of arrows, from a ready-made path. */
const lineInk = (d: string, stroke: string, strokeWidth: number, dash: string | undefined, roughness: number, seed: number): InkPath => {
    if (!roughness) return { d, stroke, strokeWidth, dash };
    const drawable = generator.path(d, { seed, roughness, stroke, strokeWidth, preserveVertices: true, disableMultiStroke: !!dash });
    return { d: drawable.sets.map(set => generator.opsToPath(set, 2)).join(' '), stroke, strokeWidth, dash };
};

/** A straight line from (0, 0) to (dx, dy). */
export const straightInk = (s: Pick<WhiteboardShapeData, 'color' | 'strokeWidth' | 'strokeStyle' | 'roughness'> & { dx: number; dy: number; seed: number }): InkPath[] => {
    const width = s.strokeWidth || 2;
    return [lineInk(`M 0 0 L ${s.dx} ${s.dy}`, s.color || '#000000', width, dashArray(s.strokeStyle, width), s.roughness ?? 0, s.seed)];
};

// --- Arrows ---

export type EdgeInk = Omit<WhiteboardEdgeData, 'startObjectId' | 'endObjectId'>;

export const edgeInk = (e: EdgeInk, seed: number): InkPath[] => {
    const width = e.strokeWidth || 2;
    const color = e.color || '#000000';
    const size = 7 + width * 2.5;
    const atStart = e.arrowType === 'start' || e.arrowType === 'both';
    const atEnd = e.arrowType === 'end' || e.arrowType === 'both';
    const d = getEdgePath(e, { start: atStart ? size * 0.7 : 0, end: atEnd ? size * 0.7 : 0 });
    const paths = [lineInk(d, color, width, dashArray(e.lineStyle, width), e.roughness ?? 0, seed)];
    const { startAngle, endAngle } = getEdgeArrowAngles(e);
    const head = (tip: Point, angle: number): InkPath => {
        const at = (back: number, side: number) =>
            `${r2(tip.x - back * Math.cos(angle) - side * Math.sin(angle))} ${r2(tip.y - back * Math.sin(angle) + side * Math.cos(angle))}`;
        return { d: `M ${at(0, 0)} L ${at(size, size / 2)} L ${at(size, -size / 2)} Z`, fill: color };
    };
    if (atStart) paths.push(head(e.startPoint, startAngle));
    if (atEnd) paths.push(head(e.endPoint, endAngle));
    return paths;
};

// --- Pen strokes ---

const mid = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

/** A pen stroke, drawn relative to `origin`. */
export const strokeInk = (s: Pick<WhiteboardStrokeData, 'points' | 'color' | 'width' | 'freehand'>, origin: Pick<Bounds, 'x' | 'y'>): InkPath[] => {
    const pts = strokePoints(s as WhiteboardStrokeData).map(p => ({ x: p.x - origin.x, y: p.y - origin.y }));
    if (pts.length === 0) return [];
    const color = s.color || '#000000';
    const width = s.width || 2;

    if (s.freehand) {
        const edge = getStroke(pts, { size: width * 2.2 + 0.8, thinning: 0.5, smoothing: 0.5, streamline: 0.45, simulatePressure: true, last: true });
        if (edge.length < 3) return [];
        const at = (x: number, y: number) => `${r2(x)} ${r2(y)}`;
        let d = `M ${at((edge[0][0] + edge[1][0]) / 2, (edge[0][1] + edge[1][1]) / 2)}`;
        for (let i = 1; i <= edge.length; i++) {
            const [x, y] = edge[i % edge.length];
            const [nx, ny] = edge[(i + 1) % edge.length];
            d += ` Q ${at(x, y)} ${at((x + nx) / 2, (y + ny) / 2)}`;
        }
        return [{ d: `${d} Z`, fill: color }];
    }

    // Strokes from before ink: an even line, smoothed through the midpoints
    let d = `M ${pts[0].x} ${pts[0].y}`;
    for (let i = 1; i < pts.length - 1; i++) {
        const m = mid(pts[i], pts[i + 1]);
        d += ` Q ${pts[i].x} ${pts[i].y} ${m.x} ${m.y}`;
    }
    const last = pts[pts.length - 1];
    d += ` L ${last.x} ${last.y}`;
    return [{ d, stroke: color, strokeWidth: width }];
};
