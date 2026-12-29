import { useCallback, useEffect, useRef, useState } from 'react';
import type { SceneChange } from '@/hooks/use-whiteboard-collab';
import { NoteObject, Scene, SceneObject } from '../tools/types';
import { followObjects } from '../objects/geometry';

/**
 * The board as shown: the shared objects, with the changes of a gesture still
 * in progress on top. A gesture previews as it goes and commits once at its end,
 * so others get one change and it undoes in one step.
 */
export const useScene = (shared: Scene | null, apply: (change: SceneChange) => void) => {
    const [scene, setScene] = useState<Scene>(() => new Map());
    // Always the latest, for handlers that run between two renders
    const sceneRef = useRef(scene);
    const sharedRef = useRef<Scene>(scene);
    // The board without the previews: what a gesture starts from
    const baseRef = useRef<Scene>(scene);
    const previews = useRef(new Map<string, SceneObject>());
    // A note's height depends on its content, so the saved one may be out of date
    const heights = useRef(new Map<string, { height: number; from?: SceneObject; to?: NoteObject }>());

    /** Puts the measured heights on the notes, and the arrows attached to them where they belong. */
    const withHeights = useCallback((next: Scene): Scene => {
        const resized: string[] = [];
        heights.current.forEach((entry, id) => {
            const o = next.get(id);
            if (o?.type !== 'whiteboard_note' || o.data.height === entry.height) return;
            if (entry.from !== o) {
                entry.from = o;
                entry.to = { ...o, data: { ...o.data, height: entry.height } };
            }
            next.set(id, entry.to!);
            resized.push(id);
        });
        if (resized.length > 0) followObjects(resized, next).forEach(e => next.set(e.id, e));
        return next;
    }, []);

    const rebuild = useCallback(() => {
        const base = withHeights(new Map(sharedRef.current));
        baseRef.current = base;
        const next = previews.current.size === 0 ? base : withHeights(new Map([...base, ...previews.current]));
        sceneRef.current = next;
        setScene(next);
    }, [withHeights]);

    useEffect(() => {
        if (!shared) return;
        sharedRef.current = shared;
        rebuild();
    }, [shared, rebuild]);

    /** Shows changed objects here only, replacing the previous preview. */
    const preview = useCallback((objects: SceneObject[]) => {
        previews.current = new Map(objects.map(o => [o.id, o]));
        rebuild();
    }, [rebuild]);

    /** The same, together with the arrows attached to the objects. */
    const previewMoved = useCallback((objects: SceneObject[]) => {
        preview(withFollowers(objects, baseRef.current));
    }, [preview]);

    const commit = useCallback((change: SceneChange) => {
        previews.current = new Map();
        const next = new Map(sharedRef.current);
        change.set?.forEach(o => next.set(o.id, o));
        change.remove?.forEach(id => next.delete(id));
        sharedRef.current = next;
        rebuild();
        apply(change);
    }, [apply, rebuild]);

    /** Changes objects together with the arrows attached to them. */
    const commitMoved = useCallback((objects: SceneObject[], opts: Pick<SceneChange, 'merge'> = {}) => {
        if (objects.length > 0) commit({ set: withFollowers(objects, baseRef.current), ...opts });
    }, [commit]);

    const setNoteHeight = useCallback((id: string, height: number) => {
        heights.current.set(id, { height });
        rebuild();
    }, [rebuild]);

    return { scene, sceneRef, preview, previewMoved, commit, commitMoved, setNoteHeight };
};

/** The objects plus the attached arrows that have to follow them. */
const withFollowers = (objects: SceneObject[], scene: Scene): SceneObject[] => {
    const next = new Map(scene);
    objects.forEach(o => next.set(o.id, o));
    const out = new Map(objects.map(o => [o.id, o]));
    followObjects(out.keys(), next).forEach(e => out.set(e.id, e));
    return [...out.values()];
};
