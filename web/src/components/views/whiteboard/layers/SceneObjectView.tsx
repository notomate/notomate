import { memo, useMemo } from 'react';
import { SceneObject, ShapeObject, StrokeObject, EdgeObject } from '../tools/types';
import { INK, CANVAS_BG } from '../ui';
import { edgeLabelBounds, frameOf } from '../objects/geometry';
import { edgeInk, seedOf, shapeInk, straightInk, strokeInk } from '../objects/ink';
import { edgeLabelStyles, shapeLabelStyles, textStyles } from './labelLayout';
import InkSvg from './InkSvg';
import NoteOverlay from '../NoteOverlay';
import ViewRefOverlay from '../ViewRefOverlay';

const Shape = ({ object: o, editing }: { object: ShapeObject; editing: boolean }) => {
    const { type, dimensions, color, strokeWidth, filled, fillColor, fillStyle, strokeStyle, roughness, roundness, text } = o.data;
    const f = frameOf(o)!;
    const paths = useMemo(() => {
        const seed = seedOf(o.id);
        if (type === 'line') return straightInk({ dx: dimensions.width, dy: dimensions.height, color, strokeWidth, strokeStyle, roughness, seed });
        const kind = type === 'circle' ? 'ellipse' : type;
        return shapeInk({ kind, width: f.width, height: f.height, color, strokeWidth, filled, fillColor, fillStyle, strokeStyle, roughness, roundness, seed });
    }, [o.id, type, dimensions.width, dimensions.height, f.width, f.height, color, strokeWidth, filled, fillColor, fillStyle, strokeStyle, roughness, roundness]);
    const label = type !== 'line' && !editing && text?.trim() ? shapeLabelStyles(o.data) : null;
    return (
        <>
            <InkSvg paths={paths} className={INK} />
            {label && <div style={label.box}><div className={INK} style={label.text}>{text}</div></div>}
        </>
    );
};

const Stroke = ({ object: o }: { object: StrokeObject }) => {
    const paths = useMemo(() => strokeInk(o.data, frameOf(o)!), [o]);
    return <InkSvg paths={paths} className={INK} />;
};

const Edge = ({ object: o, editing }: { object: EdgeObject; editing: boolean }) => {
    const paths = useMemo(() => edgeInk(o.data, seedOf(o.id)), [o]);
    const label = editing ? null : edgeLabelBounds(o);
    return (
        <>
            <InkSvg paths={paths} className={INK} />
            {label && (
                <div className={`absolute rounded ${CANVAS_BG}`} style={{ left: label.x, top: label.y, width: label.width, height: label.height, padding: '2px 0' }}>
                    <div className={INK} style={edgeLabelStyles(o.data)}>{o.data.text!.trim()}</div>
                </div>
            )}
        </>
    );
};

interface SceneObjectViewProps {
    object: SceneObject;
    /** Place in the stack, bottom first. */
    index: number;
    /** Its text is open in the inline editor, which shows it instead. */
    editing: boolean;
    /** Under the eraser: shown faded until the button is released. */
    erasing: boolean;
    workspaceId?: string;
    onNoteHeightChange: (id: string, height: number) => void;
}

/** One object on the board, in world units: the layer around it does the panning and zooming. */
const SceneObjectView = memo(({ object: o, index, editing, erasing, workspaceId, onNoteHeightChange }: SceneObjectViewProps) => {
    const f = frameOf(o);
    if (!f) return null;
    if (editing && o.type === 'whiteboard_text') return null;

    const opacity = ((o.data.opacity ?? 100) / 100) * (erasing ? 0.25 : 1);
    // Arrows are drawn in board coordinates, lines from their first end
    const origin = o.type === 'whiteboard_edge' ? { x: 0, y: 0 } : o.type === 'shape' && o.data.type === 'line' ? o.data.position : f;
    const sized = o.type === 'shape' || o.type === 'image' || o.type === 'stroke';

    return (
        <div
            data-object-id={o.id}
            className="absolute"
            style={{
                left: origin.x,
                top: origin.y,
                width: sized ? f.width : undefined,
                height: sized ? f.height : undefined,
                zIndex: index,
                opacity: opacity === 1 ? undefined : opacity,
                transform: f.angle ? `rotate(${f.angle}rad)` : undefined,
            }}
        >
            {o.type === 'stroke' && <Stroke object={o} />}
            {o.type === 'shape' && <Shape object={o} editing={editing} />}
            {o.type === 'whiteboard_edge' && <Edge object={o} editing={editing} />}
            {o.type === 'image' && (
                <img src={o.data.src} alt={o.data.name ?? ''} draggable={false} className="block h-full w-full max-w-none select-none rounded-sm object-fill" />
            )}
            {o.type === 'whiteboard_text' && <div className={INK} style={textStyles(o.data)}>{o.data.text}</div>}
            {o.type === 'whiteboard_view' && <ViewRefOverlay name={o.name ?? ''} viewType={o.data.viewType} width={f.width} height={f.height} />}
            {o.type === 'whiteboard_note' && (
                <NoteOverlay
                    viewObjectId={o.id}
                    name={o.name}
                    noteId={o.data.noteId}
                    width={f.width}
                    workspaceId={workspaceId}
                    showMeta={o.data.showMeta}
                    onHeightChange={onNoteHeightChange}
                />
            )}
        </div>
    );
});

export default SceneObjectView;
