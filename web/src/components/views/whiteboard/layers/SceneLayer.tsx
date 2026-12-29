import { memo, useMemo } from 'react';
import { Scene, Viewport } from '../tools/types';
import { sortScene } from '../objects/order';
import SceneObjectView from './SceneObjectView';

interface SceneLayerProps {
    scene: Scene;
    viewport: Viewport;
    workspaceId?: string;
    onNoteHeightChange: (id: string, height: number) => void;
    /** Object whose text is open in the inline editor. */
    editingId: string | null;
    erasingIds: Set<string>;
}

/** Everything on the board, stacked in order. Panning and zooming only change this layer's transform. */
const SceneLayer = ({ viewport, ...rest }: SceneLayerProps) => (
    <div
        className="pointer-events-none absolute left-0 top-0 isolate origin-top-left"
        style={{ zIndex: 20, transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.zoom})` }}
    >
        <Objects {...rest} />
    </div>
);

const Objects = memo(({ scene, workspaceId, onNoteHeightChange, editingId, erasingIds }: Omit<SceneLayerProps, 'viewport'>) => {
    // Kept in a fixed order in the page and stacked with z-index, so that moving
    // an object to another layer never remounts a note
    const order = useMemo(() => new Map(sortScene(scene).map((o, i) => [o.id, i])), [scene]);
    return (
        <>
            {[...scene.values()].map(o => (
                <SceneObjectView
                    key={o.id}
                    object={o}
                    index={order.get(o.id)!}
                    editing={o.id === editingId}
                    erasing={erasingIds.has(o.id)}
                    workspaceId={workspaceId}
                    onNoteHeightChange={onNoteHeightChange}
                />
            ))}
        </>
    );
});

export default SceneLayer;
