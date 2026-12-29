import { WhiteboardShapeData } from '../../../../types/view';
import { EdgeObject, Point, ShapeObject, ShapeTool, StrokeObject, TextObject, generateId } from '../tools/types';
import { TEXT_LINE_HEIGHT } from '../ui';
import { Style } from './style';

const common = (style: Style, z: number) => ({ z, ...(style.opacity !== 100 ? { opacity: style.opacity } : {}) });

export const newShape = (tool: ShapeTool, at: Point, style: Style, z: number): ShapeObject => {
    const type: WhiteboardShapeData['type'] = tool === 'circle' ? 'ellipse' : tool;
    return {
        id: generateId(),
        type: 'shape',
        data: {
            ...common(style, z),
            type,
            position: at,
            dimensions: { width: 0, height: 0 },
            color: style.color,
            strokeWidth: style.strokeWidth,
            strokeStyle: style.strokeStyle,
            roughness: style.roughness,
            ...(type !== 'line' && {
                filled: style.fill !== null,
                ...(style.fill !== null && { fillColor: style.fill }),
                fillStyle: style.fillStyle,
            }),
            ...((type === 'rectangle' || type === 'diamond') && { roundness: style.roundness }),
        },
    };
};

export const newEdge = (at: Point, style: Style, z: number): EdgeObject => ({
    id: generateId(),
    type: 'whiteboard_edge',
    name: 'Edge',
    data: {
        ...common(style, z),
        startObjectId: null,
        endObjectId: null,
        startConnectionPoint: null,
        endConnectionPoint: null,
        startPoint: at,
        endPoint: at,
        curveType: style.curveType,
        roundness: 'round',
        arrowType: style.arrowType,
        lineStyle: style.strokeStyle,
        color: style.color,
        strokeWidth: style.strokeWidth,
        roughness: style.roughness,
    },
});

export const newStroke = (at: Point, style: Style, z: number): StrokeObject => ({
    id: generateId(),
    type: 'stroke',
    data: { ...common(style, z), points: [at], color: style.color, width: style.strokeWidth, freehand: true },
});

/** A text object whose first line is centred on the point vertically. */
export const newText = (at: Point, style: Style, z: number, text = ''): TextObject => ({
    id: generateId(),
    type: 'whiteboard_text',
    name: 'Text',
    data: {
        ...common(style, z),
        position: { x: at.x, y: at.y + style.fontSize * (1 - TEXT_LINE_HEIGHT / 2 + (TEXT_LINE_HEIGHT - 1) / 2) },
        text,
        color: style.color,
        fontSize: style.fontSize,
        fontFamily: style.fontFamily,
        fontWeight: style.fontWeight,
        fontStyle: style.fontStyle,
        textDecoration: style.textDecoration,
        textAlign: style.textAlign,
    },
});
