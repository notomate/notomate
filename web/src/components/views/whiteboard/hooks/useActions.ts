import { useCallback, useMemo, useRef } from 'react';
import { Point, SceneObject, ShapeObject, generateId, withData } from '../tools/types';
import { frameOf, translate } from '../objects/geometry';
import { cloneObjects, deserialize, releaseEdges, serialize } from '../objects/clipboard';
import { Alignment, Axis, align, distribute } from '../objects/arrange';
import { getGroupId } from '../objects/groups';
import { LayerMove, reorder, sortScene } from '../objects/order';
import { Style, applyStyle, readStyle } from '../objects/style';
import { useScene } from './useScene';

interface UseActionsOptions {
    board: ReturnType<typeof useScene>;
    selectedIds: string[];
    setSelectedIds: (ids: string[]) => void;
    /** Where pasted things go: at the pointer, or the middle of the screen. */
    pastePoint: () => Point;
    onStyleChange: (patch: Partial<Style>) => void;
}

// Also kept here, because reading the system clipboard from a menu needs a permission
let copiedObjects: string | null = null;
let copiedStyle: Partial<Style> | null = null;

/** Everything that can be done to the selection. */
export const useActions = (options: UseActionsOptions) => {
    const opts = useRef(options);
    opts.current = options;

    const selected = useCallback((): SceneObject[] => {
        const { board, selectedIds } = opts.current;
        return selectedIds.map(id => board.sceneRef.current.get(id)).filter((o): o is SceneObject => !!o);
    }, []);

    return useMemo(() => {
        const scene = () => opts.current.board.sceneRef.current;
        const free = () => selected().filter(o => !o.data.locked);
        const commit = (set: SceneObject[]) => {
            if (set.length > 0) opts.current.board.commit({ set });
        };

        const remove = () => {
            const ids = free().map(o => o.id);
            if (ids.length === 0) return;
            opts.current.board.commit({ set: releaseEdges(new Set(ids), scene()), remove: ids });
            opts.current.setSelectedIds([]);
        };

        const insert = (objects: SceneObject[], place: { at: Point } | { by: Point }) => {
            const copies = cloneObjects(objects, scene(), place);
            commit(copies);
            opts.current.setSelectedIds(copies.map(o => o.id));
        };

        const copy = (): string | null => {
            const { selectedIds } = opts.current;
            if (selectedIds.length === 0) return null;
            copiedObjects = serialize(selectedIds, scene());
            return copiedObjects;
        };

        /** Pastes copied objects; false when the text isn't any. */
        const paste = (text: string | null = copiedObjects): boolean => {
            const objects = text ? deserialize(text) : null;
            if (!objects || objects.length === 0) return false;
            insert(objects, { at: opts.current.pastePoint() });
            return true;
        };

        const setGroup = (groupId: string | undefined) => commit(selected().map(o => {
            const data = { ...o.data };
            if (groupId) data.groupId = groupId;
            else delete data.groupId;
            return { ...o, data } as SceneObject;
        }));

        return {
            remove,
            copy,
            paste,
            canPaste: () => copiedObjects !== null,
            cut: () => {
                const text = copy();
                remove();
                return text;
            },
            duplicate: () => {
                const { selectedIds } = opts.current;
                const picked = new Set(selectedIds);
                if (picked.size > 0) insert(sortScene(scene()).filter(o => picked.has(o.id)), { by: { x: 16, y: 16 } });
            },
            selectAll: () => opts.current.setSelectedIds([...scene().values()].filter(o => !o.data.locked).map(o => o.id)),
            group: () => { if (selected().length > 1) setGroup(generateId()); },
            ungroup: () => { if (opts.current.selectedIds.some(id => getGroupId(id, scene()))) setGroup(undefined); },
            order: (move: LayerMove) => commit(reorder(scene(), opts.current.selectedIds, move)),
            align: (how: Alignment) => opts.current.board.commitMoved(align(free().map(o => o.id), scene(), how)),
            distribute: (axis: Axis) => opts.current.board.commitMoved(distribute(free().map(o => o.id), scene(), axis)),
            toggleLock: () => {
                const objects = selected();
                const locked = !objects.every(o => o.data.locked);
                commit(objects.map(o => withData(o, { locked })));
                if (locked) opts.current.setSelectedIds([]);
            },
            nudge: (dx: number, dy: number) => {
                const ids = new Set(free().map(o => o.id));
                // Attached arrows follow their objects instead
                const moving = free().filter(o => o.type !== 'whiteboard_edge' || (!o.data.startObjectId && !o.data.endObjectId) ||
                    (ids.has(o.data.startObjectId ?? '') && ids.has(o.data.endObjectId ?? '')));
                opts.current.board.commitMoved(moving.map(o => translate(o, dx, dy)), { merge: 'nudge' });
            },
            setStyle: (patch: Partial<Style>) => {
                const objects = free();
                const changed = objects.map(o => applyStyle(o, patch)).filter((o, i) => o !== objects[i]);
                // Quick changes in a row, such as dragging in the colour picker, undo together
                if (changed.length > 0) opts.current.board.commitMoved(changed, { merge: `style:${Object.keys(patch).join()}` });
                opts.current.onStyleChange(patch);
            },
            copyStyle: () => { copiedStyle = readStyle(selected().slice(0, 1)); },
            pasteStyle: () => {
                const patch = copiedStyle;
                if (!patch) return;
                const objects = free();
                commit(objects.map(o => applyStyle(o, patch)).filter((o, i) => o !== objects[i]));
            },
            canPasteStyle: () => copiedStyle !== null,
            convertShape: (type: 'rectangle' | 'diamond' | 'ellipse') => {
                const objects = free().filter((o): o is ShapeObject => o.type === 'shape' && o.data.type !== 'line' && o.data.type !== type);
                commit(objects.map(o => {
                    const f = frameOf(o)!;
                    return withData(o, { type, position: { x: f.x, y: f.y }, dimensions: { width: f.width, height: f.height } });
                }));
            },
        };
    }, [selected]);
};
