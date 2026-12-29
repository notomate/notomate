import { Bounds, Scene } from '../tools/types';
import { boundsOfAll } from './geometry';

/**
 * Groups are stored as a shared `groupId` on each member's data, so they sync
 * like everything else and an undo, a remote delete or a missing member never
 * leaves a dangling group.
 */
export const getGroupId = (id: string, scene: Scene): string | undefined => scene.get(id)?.data.groupId || undefined;

/** Ids of every object in the group. */
export const getGroupMembers = (groupId: string, scene: Scene): string[] =>
    [...scene.values()].filter(o => o.data.groupId === groupId).map(o => o.id);

/** The ids plus every other member of the groups they belong to (order kept, no duplicates). */
export const expandToGroups = (ids: string[], scene: Scene): string[] => {
    const out = new Set<string>();
    ids.forEach(id => {
        out.add(id);
        const gid = getGroupId(id, scene);
        if (gid) getGroupMembers(gid, scene).forEach(m => out.add(m));
    });
    return [...out];
};

/** The group the selection is exactly made of, or null. */
export const selectedGroupId = (ids: string[], scene: Scene): string | null => {
    if (ids.length < 2) return null;
    const gid = getGroupId(ids[0], scene);
    if (!gid || !ids.every(id => getGroupId(id, scene) === gid)) return null;
    return getGroupMembers(gid, scene).length === ids.length ? gid : null;
};

/** Bounds of each group that has a member in `ids`. */
export const getGroupBounds = (ids: string[], scene: Scene): Map<string, Bounds> => {
    const result = new Map<string, Bounds>();
    ids.forEach(id => {
        const gid = getGroupId(id, scene);
        if (!gid || result.has(gid)) return;
        const b = boundsOfAll(getGroupMembers(gid, scene).map(m => scene.get(m)!));
        if (b) result.set(gid, b);
    });
    return result;
};
