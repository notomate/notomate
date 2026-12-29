import React, { CSSProperties, useLayoutEffect, useRef } from 'react';
import { EdgeObject, ShapeObject, TextObject, Viewport } from './tools/types';
import { CANVAS_BG, INK } from './ui';
import { frameOf } from './objects/geometry';
import { edgeMidpoint } from './objects/edgeGeometry';
import { edgeLabelStyles, shapeLabelStyles, textStyles } from './layers/labelLayout';

/** Objects whose text can be edited in place. */
export type TextHolder = ShapeObject | TextObject | EdgeObject;

interface InlineTextEditorProps {
    object: TextHolder;
    viewport: Viewport;
    /** Called once, with the final text, when editing ends (blur, Escape or Ctrl/⌘+Enter). */
    onCommit: (text: string) => void;
}

/**
 * Edits a text object, a shape's label or an arrow's label in place, laid out
 * exactly like the finished text.
 */
const InlineTextEditor: React.FC<InlineTextEditorProps> = ({ object: o, viewport, onCommit }) => {
    const ref = useRef<HTMLDivElement>(null);
    const done = useRef(false);

    // Seed the content once and select it all, so typing replaces it. A layout
    // effect, so that when the editor is mounted with flushSync from a tap the
    // focus happens inside the gesture and mobile browsers open the keyboard.
    useLayoutEffect(() => {
        const el = ref.current;
        if (!el) return;
        el.innerText = o.data.text ?? '';
        el.focus({ preventScroll: true });
        const range = document.createRange();
        range.selectNodeContents(el);
        const sel = window.getSelection();
        sel?.removeAllRanges();
        sel?.addRange(range);
        // Only on mount: later remote updates must not reset what is being typed
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const finish = () => {
        if (done.current) return;
        done.current = true;
        onCommit((ref.current?.innerText ?? '').replace(/\n+$/, ''));
    };

    const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
        // Enter / Escape belong to the IME while it is composing (229 covers Safari,
        // which sends the confirming Enter after compositionend)
        if (e.nativeEvent.isComposing || e.keyCode === 229) return;
        if (e.key === 'Escape' || (e.key === 'Enter' && (e.ctrlKey || e.metaKey))) {
            e.preventDefault();
            ref.current?.blur();
        }
    };

    const editable = (style: CSSProperties) => (
        <div
            ref={ref}
            className={INK}
            contentEditable="plaintext-only"
            suppressContentEditableWarning
            spellCheck={false}
            onBlur={finish}
            onKeyDown={handleKeyDown}
            // Keep pointer gestures inside the editor from reaching the canvas
            onMouseDown={(e) => e.stopPropagation()}
            onTouchStart={(e) => e.stopPropagation()}
            style={{ ...style, outline: 'none', cursor: 'text', minWidth: '1ch', pointerEvents: 'auto' }}
        />
    );

    const f = frameOf(o);
    if (!f) return null;

    let content: React.ReactNode;
    if (o.type === 'whiteboard_edge') {
        const mid = edgeMidpoint(o.data);
        content = (
            <div className={`absolute rounded px-1.5 py-0.5 ${CANVAS_BG}`} style={{ left: mid.x, top: mid.y, transform: 'translate(-50%, -50%)' }}>
                {editable(edgeLabelStyles(o.data))}
            </div>
        );
    } else {
        const position: CSSProperties = { left: f.x, top: f.y, transform: f.angle ? `rotate(${f.angle}rad)` : undefined };
        if (o.type === 'shape') {
            const label = shapeLabelStyles(o.data);
            content = (
                <div className="absolute" style={{ ...position, width: f.width, height: f.height }}>
                    <div style={label.box}>{editable(label.text)}</div>
                </div>
            );
        } else {
            content = <div className="absolute" style={position}>{editable(textStyles(o.data))}</div>;
        }
    }

    return (
        <div
            className="pointer-events-none absolute left-0 top-0 origin-top-left"
            style={{ zIndex: 45, transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.zoom})` }}
        >
            {content}
        </div>
    );
};

export default InlineTextEditor;
