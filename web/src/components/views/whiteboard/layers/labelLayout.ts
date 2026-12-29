import { CSSProperties } from 'react';
import { WhiteboardShapeData, WhiteboardTextData, WhiteboardEdgeData } from '../../../../types/view';
import { SHAPE_TEXT_PADDING, SHAPE_TEXT_SIZE, TEXT_LINE_HEIGHT } from '../ui';

/** The part of a shape its label may use, as a share of its width and height. */
export const labelShare = (type: WhiteboardShapeData['type']): number =>
    type === 'rectangle' ? 1 : type === 'diamond' ? 0.5 : Math.SQRT1_2;

/**
 * Styles of a shape's label: `box` covers the shape's text area and centres its
 * child, `text` is the font. Shared with the inline editor so the text doesn't
 * jump when editing starts or ends.
 */
export const shapeLabelStyles = (d: WhiteboardShapeData): { box: CSSProperties; text: CSSProperties } => {
    const inset = `${((1 - labelShare(d.type)) / 2) * 100}%`;
    return {
        box: {
            position: 'absolute',
            inset,
            padding: SHAPE_TEXT_PADDING,
            display: 'flex',
            alignItems: 'center',
            justifyContent: d.textAlign === 'left' ? 'flex-start' : d.textAlign === 'right' ? 'flex-end' : 'center',
        },
        text: {
            maxWidth: '100%',
            fontFamily: d.fontFamily || 'sans-serif',
            fontSize: d.fontSize || SHAPE_TEXT_SIZE,
            fontWeight: d.fontWeight || 'normal',
            fontStyle: d.fontStyle || 'normal',
            textDecoration: d.textDecoration || 'none',
            color: d.color || '#000000',
            lineHeight: TEXT_LINE_HEIGHT,
            textAlign: d.textAlign || 'center',
            whiteSpace: 'pre-wrap',
            overflowWrap: 'anywhere',
        },
    };
};

export const textStyles = (d: WhiteboardTextData): CSSProperties => ({
    fontFamily: d.fontFamily || 'sans-serif',
    fontSize: d.fontSize || 16,
    fontWeight: d.fontWeight || 'normal',
    fontStyle: d.fontStyle || 'normal',
    textDecoration: d.textDecoration || 'none',
    textAlign: d.textAlign || 'left',
    color: d.color || '#000000',
    whiteSpace: 'pre',
    lineHeight: TEXT_LINE_HEIGHT,
});

export const edgeLabelStyles = (d: WhiteboardEdgeData): CSSProperties => ({
    fontFamily: 'sans-serif',
    fontSize: d.fontSize || SHAPE_TEXT_SIZE,
    color: d.color || '#000000',
    whiteSpace: 'pre',
    lineHeight: TEXT_LINE_HEIGHT,
    textAlign: 'center',
});
