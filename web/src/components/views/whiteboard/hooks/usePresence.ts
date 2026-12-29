import { useCallback, useEffect, useRef, useState } from 'react';
import type { HocuspocusProvider } from '@hocuspocus/provider';
import { Point } from '../tools/types';

/** Someone else on the board. */
export interface Peer {
    clientId: number;
    name: string;
    color: string;
    cursor: Point | null;
    selection: string[];
}

const COLORS = ['#e8590c', '#2f9e44', '#1c7ed6', '#ae3ec9', '#d6336c', '#0c8599', '#5f3dc4'];
const SEND_EVERY = 50;

const colorOf = (key: string) => {
    let hash = 0;
    for (const ch of key) hash = (hash * 31 + ch.charCodeAt(0)) | 0;
    return COLORS[Math.abs(hash) % COLORS.length];
};

const isPoint = (p: unknown): p is Point => {
    const q = p as Point | null;
    return !!q && Number.isFinite(q.x) && Number.isFinite(q.y);
};

interface UsePresenceOptions {
    provider: HocuspocusProvider | null;
    user: { id: string; name: string } | null;
    /** Off for readers: they neither show up on the board nor see who is there. */
    enabled: boolean;
    selection: string[];
}

/** Live cursors and selections of the people editing the board. */
export const usePresence = ({ provider, user, enabled, selection }: UsePresenceOptions) => {
    const [peers, setPeers] = useState<Peer[]>([]);
    const awareness = enabled ? provider?.awareness ?? null : null;
    const userId = user?.id;
    const userName = user?.name;

    useEffect(() => {
        if (!awareness || !userId) return;
        awareness.setLocalStateField('board', { name: userName, color: colorOf(userId) });
        const read = () => {
            const next: Peer[] = [];
            awareness.getStates().forEach((state, clientId) => {
                const who = state.board as { name?: unknown; color?: unknown } | null | undefined;
                if (clientId === awareness.clientID || typeof who?.name !== 'string') return;
                next.push({
                    clientId,
                    name: who.name.slice(0, 60),
                    color: COLORS.includes(who.color as string) ? who.color as string : COLORS[0],
                    cursor: isPoint(state.cursor) ? state.cursor : null,
                    selection: Array.isArray(state.selection) ? state.selection.filter((id: unknown) => typeof id === 'string') : [],
                });
            });
            setPeers(next);
        };
        awareness.on('change', read);
        read();
        return () => {
            awareness.off('change', read);
            awareness.setLocalStateField('board', null);
            setPeers([]);
        };
    }, [awareness, userId, userName]);

    useEffect(() => {
        awareness?.setLocalStateField('selection', selection);
    }, [awareness, selection]);

    const pending = useRef<Point | null>(null);
    const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
    useEffect(() => () => {
        if (timer.current) clearTimeout(timer.current);
        timer.current = null;
    }, [awareness]);

    /** Tells the others where the pointer is; null when it has left the board. */
    const sendCursor = useCallback((p: Point | null) => {
        if (!awareness) return;
        pending.current = p;
        timer.current ??= setTimeout(() => {
            timer.current = null;
            awareness.setLocalStateField('cursor', pending.current);
        }, SEND_EVERY);
    }, [awareness]);

    return { peers, sendCursor };
};
