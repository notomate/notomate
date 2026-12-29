import { AttachTarget, frameOf, isLinear } from '../objects/geometry';
import { getGroupBounds } from '../objects/groups';
import { getEdgePath } from '../objects/edgeGeometry';
import { OUTLINE_GAP, SelectionHandles } from '../objects/handles';
import { SnapGuide } from '../objects/snapping';
import { Peer } from '../hooks/usePresence';
import { Bounds, Frame, Point, Scene, SceneObject, Viewport } from '../tools/types';

interface OverlayLayerProps {
    scene: Scene;
    viewport: Viewport;
    selectedIds: string[];
    /** Null hides the handles, such as while the selection is being moved. */
    handles: SelectionHandles | null;
    marquee: Bounds | null;
    guides: SnapGuide[];
    /** Where the arrow end being dragged will attach. */
    attach: AttachTarget | null;
    peers: Peer[];
}

const PRIMARY = 'var(--primary)';

/** Selection outlines, handles and guides. Drawn in screen pixels, so they look the same at any zoom. */
const OverlayLayer = ({ scene, viewport: v, selectedIds, handles, marquee, guides, attach, peers }: OverlayLayerProps) => {
    const at = (p: Point): Point => ({ x: p.x * v.zoom + v.x, y: p.y * v.zoom + v.y });

    const box = (f: Bounds & { angle?: number }, gap: number) => {
        const { x, y } = at(f);
        const width = f.width * v.zoom;
        const height = f.height * v.zoom;
        return {
            x: x - gap,
            y: y - gap,
            width: width + gap * 2,
            height: height + gap * 2,
            transform: f.angle ? `rotate(${(f.angle * 180) / Math.PI} ${x + width / 2} ${y + height / 2})` : undefined,
        };
    };

    const outline = (o: SceneObject, color: string, key: string) => {
        if (isLinear(o)) {
            const d = o.type === 'whiteboard_edge'
                ? getEdgePath(o.data)
                : `M ${o.data.position.x} ${o.data.position.y} l ${o.data.dimensions.width} ${o.data.dimensions.height}`;
            return (
                <path
                    key={key} d={d} fill="none" stroke={color} strokeWidth={1.5} vectorEffect="non-scaling-stroke" opacity={0.6}
                    transform={`translate(${v.x} ${v.y}) scale(${v.zoom})`}
                />
            );
        }
        const f: Frame | null = frameOf(o);
        return f && <rect key={key} {...box(f, OUTLINE_GAP)} rx={2} fill="none" stroke={color} strokeWidth={1.25} />;
    };

    const selected = selectedIds.map(id => scene.get(id)).filter((o): o is SceneObject => !!o);
    const turn = handles?.rotate ? at(handles.rotate) : null;

    return (
        <svg className="pointer-events-none absolute inset-0 h-full w-full" style={{ zIndex: 30 }} aria-hidden="true">
            {peers.flatMap(p => p.selection.map(id => {
                const o = scene.get(id);
                return o && outline(o, p.color, `peer-${p.clientId}-${id}`);
            }))}

            {selected.map(o => outline(o, PRIMARY, `sel-${o.id}`))}

            {[...getGroupBounds(selectedIds, scene)].map(([id, b]) => (
                <rect key={`group-${id}`} {...box(b, OUTLINE_GAP * 2.2)} rx={4} fill="none" stroke={PRIMARY} strokeWidth={1.25} strokeDasharray="6 4" />
            ))}

            {handles && (
                <>
                    {selected.length > 1 && handles.frame && (
                        <rect {...box(handles.frame, 0)} fill="none" stroke={PRIMARY} strokeWidth={1.25} strokeDasharray="2 3" />
                    )}
                    {handles.connect.map(({ side, at: p }) => (
                        <circle key={side} cx={at(p).x} cy={at(p).y} r={4} fill={PRIMARY} opacity={0.45} />
                    ))}
                    {turn && <circle cx={turn.x} cy={turn.y} r={5} fill="#fff" stroke={PRIMARY} strokeWidth={1.5} />}
                    {handles.corners.map(({ handle: h, at: p }) => {
                        const q = at(p);
                        return (
                            <rect
                                key={`${h.sx}${h.sy}`} x={q.x - 4.5} y={q.y - 4.5} width={9} height={9} rx={2.5}
                                fill="#fff" stroke={PRIMARY} strokeWidth={1.5}
                                transform={handles.frame?.angle ? `rotate(${(handles.frame.angle * 180) / Math.PI} ${q.x} ${q.y})` : undefined}
                            />
                        );
                    })}
                    {handles.ends.map(({ end, at: p }) => (
                        <circle key={end} cx={at(p).x} cy={at(p).y} r={5} fill="#fff" stroke={PRIMARY} strokeWidth={1.5} />
                    ))}
                </>
            )}

            {guides.map((g, i) => {
                const a = at(g.from);
                const b = at(g.to);
                return <line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#f03e3e" strokeWidth={1} />;
            })}

            {attach && (() => {
                const o = scene.get(attach.objectId);
                const p = at(attach.position);
                return (
                    <>
                        {o && frameOf(o) && <rect {...box(frameOf(o)!, 3)} rx={4} fill="none" stroke={PRIMARY} strokeWidth={3} opacity={0.35} />}
                        <circle cx={p.x} cy={p.y} r={6} fill={PRIMARY} opacity={0.7} />
                    </>
                );
            })()}

            {marquee && (
                <rect {...box(marquee, 0)} style={{ fill: 'color-mix(in srgb, var(--primary) 8%, transparent)', stroke: PRIMARY }} strokeWidth={1} />
            )}
        </svg>
    );
};

export default OverlayLayer;
