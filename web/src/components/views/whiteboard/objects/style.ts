import { WhiteboardEdgeData, WhiteboardFillStyle, WhiteboardStrokeStyle, WhiteboardTextData } from '../../../../types/view';
import { SceneObject, Tool } from '../tools/types';
import { SHAPE_TEXT_SIZE, TEXT_SIZE } from '../ui';

/** Everything the style panel can set. */
export interface Style {
    color: string;
    /** Background; null = transparent. */
    fill: string | null;
    fillStyle: WhiteboardFillStyle;
    strokeWidth: number;
    strokeStyle: WhiteboardStrokeStyle;
    roughness: number;
    roundness: 'sharp' | 'round';
    curveType: WhiteboardEdgeData['curveType'];
    arrowType: WhiteboardEdgeData['arrowType'];
    fontFamily: NonNullable<WhiteboardTextData['fontFamily']>;
    fontSize: number;
    fontWeight: NonNullable<WhiteboardTextData['fontWeight']>;
    fontStyle: NonNullable<WhiteboardTextData['fontStyle']>;
    textDecoration: NonNullable<WhiteboardTextData['textDecoration']>;
    textAlign: NonNullable<WhiteboardTextData['textAlign']>;
    opacity: number;
    showMeta: boolean;
}

export type StyleKey = keyof Style;

export const DEFAULT_STYLE: Style = {
    color: '#1e1e1e',
    fill: null,
    fillStyle: 'solid',
    strokeWidth: 2,
    strokeStyle: 'solid',
    roughness: 0,
    roundness: 'round',
    curveType: 'elbow',
    arrowType: 'end',
    fontFamily: 'sans-serif',
    fontSize: TEXT_SIZE,
    fontWeight: 'normal',
    fontStyle: 'normal',
    textDecoration: 'none',
    textAlign: 'left',
    opacity: 100,
    showMeta: false,
};

const FONT: StyleKey[] = ['fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'textDecoration', 'textAlign'];
const LINE: StyleKey[] = ['color', 'strokeWidth', 'strokeStyle', 'roughness', 'opacity'];
const CLOSED: StyleKey[] = [...LINE, 'fill', 'fillStyle'];

/** What can be set for objects drawn with a tool; empty = the tool draws nothing itself. */
export const toolKeys = (tool: Tool): StyleKey[] => {
    switch (tool) {
        case 'pen': return ['color', 'strokeWidth', 'opacity'];
        case 'line': return LINE;
        case 'edge': return [...LINE, 'curveType', 'arrowType'];
        case 'circle': return CLOSED;
        case 'rectangle':
        case 'diamond': return [...CLOSED, 'roundness'];
        case 'text': return ['color', ...FONT, 'opacity'];
        default: return [];
    }
};

const objectKeys = (o: SceneObject): StyleKey[] => {
    switch (o.type) {
        case 'stroke': return toolKeys('pen');
        case 'whiteboard_text': return toolKeys('text');
        case 'whiteboard_edge': return o.data.text ? [...toolKeys('edge'), 'fontSize'] : toolKeys('edge');
        case 'whiteboard_note': return ['showMeta', 'opacity'];
        case 'image':
        case 'whiteboard_view': return ['opacity'];
        case 'shape': {
            const { type, text } = o.data;
            const keys = toolKeys(type === 'ellipse' ? 'circle' : type);
            return text?.trim() ? [...keys, ...FONT] : keys;
        }
    }
};

const read = (o: SceneObject): Partial<Style> => {
    const d = o.data;
    const out: Partial<Style> = { opacity: d.opacity ?? 100 };
    if (o.type === 'whiteboard_note') return { ...out, showMeta: !!o.data.showMeta };
    if (o.type === 'image' || o.type === 'whiteboard_view') return out;
    out.color = o.data.color || '#000000';
    if (o.type === 'stroke') return { ...out, strokeWidth: o.data.width };
    if (o.type === 'whiteboard_edge') {
        const e = o.data;
        return {
            ...out, strokeWidth: e.strokeWidth, strokeStyle: e.lineStyle ?? 'solid', roughness: e.roughness ?? 0,
            curveType: e.curveType ?? 'straight', arrowType: e.arrowType ?? 'end', fontSize: e.fontSize || SHAPE_TEXT_SIZE,
        };
    }
    const t = o.data;
    Object.assign(out, {
        fontFamily: t.fontFamily ?? 'sans-serif',
        fontSize: t.fontSize || SHAPE_TEXT_SIZE,
        fontWeight: t.fontWeight ?? 'normal',
        fontStyle: t.fontStyle ?? 'normal',
        textDecoration: t.textDecoration ?? 'none',
        textAlign: t.textAlign ?? (o.type === 'shape' ? 'center' : 'left'),
    } satisfies Partial<Style>);
    if (o.type === 'shape') {
        const s = o.data;
        Object.assign(out, {
            fill: s.filled ? s.fillColor || s.color : null,
            fillStyle: s.fillStyle ?? 'solid',
            strokeWidth: s.strokeWidth,
            strokeStyle: s.strokeStyle ?? 'solid',
            roughness: s.roughness ?? 0,
            roundness: s.roundness ?? 'sharp',
        } satisfies Partial<Style>);
    }
    return out;
};

/** The style of some objects: every key any of them has, from the first one that has it. */
export const readStyle = (objects: SceneObject[]): Partial<Style> => {
    const out: Record<string, unknown> = {};
    objects.forEach(o => {
        const style = read(o);
        objectKeys(o).forEach(k => { if (!(k in out)) out[k] = style[k]; });
    });
    return out as Partial<Style>;
};

/** The object with the parts of a style that apply to it; the same object when none do. */
export const applyStyle = (o: SceneObject, patch: Partial<Style>): SceneObject => {
    const keys = objectKeys(o).filter(k => patch[k] !== undefined);
    if (keys.length === 0) return o;
    const data: Record<string, unknown> = { ...o.data };
    keys.forEach(k => {
        if (k === 'fill') {
            data.filled = patch.fill !== null;
            if (patch.fill) data.fillColor = patch.fill;
            else delete data.fillColor;
        } else if (k === 'strokeWidth' && o.type === 'stroke') data.width = patch.strokeWidth;
        else if (k === 'strokeStyle' && o.type === 'whiteboard_edge') data.lineStyle = patch.strokeStyle;
        else data[k] = patch[k];
    });
    return { ...o, data } as unknown as SceneObject;
};

// --- Remembered defaults ---

const STORAGE_KEY = 'whiteboard-style';

export const loadStyle = (): Style => {
    try {
        const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as Record<string, unknown>;
        const style: Record<string, unknown> = { ...DEFAULT_STYLE };
        for (const [key, value] of Object.entries(DEFAULT_STYLE)) {
            const same = key === 'fill' ? saved.fill === null || typeof saved.fill === 'string' : typeof saved[key] === typeof value;
            if (key in saved && same) style[key] = saved[key];
        }
        return style as unknown as Style;
    } catch {
        return DEFAULT_STYLE;
    }
};

export const saveStyle = (style: Style) => {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(style));
    } catch {
        // Storage full or blocked: new objects just start from the usual defaults
    }
};
