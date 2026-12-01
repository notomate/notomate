import { CanvasObject, WhiteboardObject, Bounds } from '../tools/types';
import { getObjectBounds } from './bounds';

/**
 * Groups are stored as a shared `groupId` on each member's data, so they sync
 * through the same canvas / view object maps as everything else and an
 * undo, a remote delete or a missing member never leaves a dangling group.
 */
export const getGroupId = (
    id: string,
    canvasObjects: Map<string, CanvasObject>,
    viewObjects: Map<string, WhiteboardObject>,
): string | undefined => {
    const data = (canvasObjects.get(id)?.data ?? viewObjects.get(id)?.data) as { groupId?: string } | undefined;
    return data?.groupId || undefined;
};

/** Ids of every object in the group. */
export const getGroupMembers = (
    groupId: string,
    canvasObjects: Map<string, CanvasObject>,
    viewObjects: Map<string, WhiteboardObject>,
): string[] => {
    const ids: string[] = [];
    canvasObjects.forEach((o, id) => { if ((o.data as { groupId?: string })?.groupId === groupId) ids.push(id); });
    viewObjects.forEach((o, id) => { if (o.data?.groupId === groupId) ids.push(id); });
    return ids;
};

/** The ids plus every other member of the groups they belong to (order kept, no duplicates). */
export const expandToGroups = (
    ids: string[],
    canvasObjects: Map<string, CanvasObject>,
    viewObjects: Map<string, WhiteboardObject>,
): string[] => {
    const out = new Set<string>();
    ids.forEach(id => {
        out.add(id);
        const gid = getGroupId(id, canvasObjects, viewObjects);
        if (gid) getGroupMembers(gid, canvasObjects, viewObjects).forEach(m => out.add(m));
    });
    return [...out];
};

/** The group the selection is exactly made of, or null. */
export const selectedGroupId = (
    ids: string[],
    canvasObjects: Map<string, CanvasObject>,
    viewObjects: Map<string, WhiteboardObject>,
): string | null => {
    if (ids.length < 2) return null;
    const gid = getGroupId(ids[0], canvasObjects, viewObjects);
    if (!gid) return null;
    if (!ids.every(id => getGroupId(id, canvasObjects, viewObjects) === gid)) return null;
    return getGroupMembers(gid, canvasObjects, viewObjects).length === ids.length ? gid : null;
};

/** Union of the bounds of each group that has a member in `ids`. */
export const getGroupBounds = (
    ids: string[],
    canvasObjects: Map<string, CanvasObject>,
    viewObjects: Map<string, WhiteboardObject>,
    ctx?: CanvasRenderingContext2D | null,
): Map<string, Bounds> => {
    const result = new Map<string, Bounds>();
    const groups = new Set<string>();
    ids.forEach(id => {
        const gid = getGroupId(id, canvasObjects, viewObjects);
        if (gid) groups.add(gid);
    });
    groups.forEach(gid => {
        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
        getGroupMembers(gid, canvasObjects, viewObjects).forEach(id => {
            const b = getObjectBounds(id, canvasObjects, viewObjects, ctx);
            if (!b) return;
            minX = Math.min(minX, b.x, b.x + b.width);
            minY = Math.min(minY, b.y, b.y + b.height);
            maxX = Math.max(maxX, b.x, b.x + b.width);
            maxY = Math.max(maxY, b.y, b.y + b.height);
        });
        if (isFinite(minX)) result.set(gid, { x: minX, y: minY, width: maxX - minX, height: maxY - minY });
    });
    return result;
};
