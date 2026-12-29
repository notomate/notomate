import {
    WhiteboardStrokeData, WhiteboardShapeData, WhiteboardImageData, WhiteboardTextData,
    WhiteboardEdgeData, WhiteboardNoteData, WhiteboardViewRefData, WhiteboardObjectBase,
} from '../../../../types/view';

export type Tool = 'hand' | 'select' | 'pen' | 'eraser' | 'rectangle' | 'diamond' | 'circle' | 'line' | 'text' | 'note' | 'map' | 'calendar' | 'edge' | 'image';

/** Tools grouped under the toolbox's "Shape" button (picked in its sub-menu). */
export const SHAPE_TOOLS = ['rectangle', 'diamond', 'circle', 'line'] as const;
export type ShapeTool = typeof SHAPE_TOOLS[number];

/** Tools grouped under the toolbox's "Object" button (picked in its sub-menu). */
export const OBJECT_TOOLS = ['note', 'map', 'calendar'] as const;
export type ObjectTool = typeof OBJECT_TOOLS[number];

export const isShapeTool = (t: Tool): t is ShapeTool => (SHAPE_TOOLS as readonly Tool[]).includes(t);
export const isObjectTool = (t: Tool): t is ObjectTool => (OBJECT_TOOLS as readonly Tool[]).includes(t);

/** Letter shortcuts for each tool (the same as Excalidraw's where it has the tool). */
export const TOOL_SHORTCUTS: Partial<Record<Tool, string>> = {
    hand: 'H',
    select: 'V',
    rectangle: 'R',
    diamond: 'D',
    circle: 'O',
    edge: 'A',
    line: 'L',
    pen: 'P',
    text: 'T',
    note: 'N',
    eraser: 'E',
    image: 'I',
};

/** Number-row shortcuts, shown as the small badge on each toolbar button. */
export const TOOL_NUMBERS: Partial<Record<Tool, string>> = {
    select: '1',
    rectangle: '2',
    diamond: '3',
    circle: '4',
    edge: '5',
    line: '6',
    pen: '7',
    text: '8',
    image: '9',
    eraser: '0',
};

interface ObjectOf<T extends string, D> {
    id: string;
    type: T;
    name?: string;
    data: D & WhiteboardObjectBase;
}

export type StrokeObject = ObjectOf<'stroke', WhiteboardStrokeData>;
export type ShapeObject = ObjectOf<'shape', WhiteboardShapeData>;
export type ImageObject = ObjectOf<'image', WhiteboardImageData>;
export type TextObject = ObjectOf<'whiteboard_text', WhiteboardTextData>;
export type NoteObject = ObjectOf<'whiteboard_note', WhiteboardNoteData>;
export type ViewRefObject = ObjectOf<'whiteboard_view', WhiteboardViewRefData>;
export type EdgeObject = ObjectOf<'whiteboard_edge', WhiteboardEdgeData>;

/**
 * Anything on the board. Strokes, shapes and images are stored with the view
 * ("canvas objects"); the rest are view objects, with a row each on the server.
 */
export type SceneObject = StrokeObject | ShapeObject | ImageObject | TextObject | NoteObject | ViewRefObject | EdgeObject;
export type Scene = Map<string, SceneObject>;

export const isCanvasObject = (o: SceneObject) => o.type === 'stroke' || o.type === 'shape' || o.type === 'image';

/** The object with some of its data changed. */
export const withData = <T extends SceneObject>(o: T, patch: Partial<T['data']>): T =>
    ({ ...o, data: { ...o.data, ...patch } });

export interface Viewport {
    x: number;
    y: number;
    zoom: number;
}

export interface Point {
    x: number;
    y: number;
}

export interface Bounds {
    x: number;
    y: number;
    width: number;
    height: number;
}

/** An object's own box: `x`/`y`/`width`/`height` before it is rotated by `angle` around its centre. */
export interface Frame extends Bounds {
    angle: number;
}

/** Which way a handle pulls: -1 = left / top edge, 1 = right / bottom edge, 0 = neither. */
export interface ResizeHandle {
    sx: -1 | 0 | 1;
    sy: -1 | 0 | 1;
}

export const generateId = (): string =>
    `${Date.now()}-${Math.random().toString(36).slice(2, 11)}`;
