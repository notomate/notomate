import { Peer } from '../hooks/usePresence';
import { Viewport } from '../tools/types';

/** Pointers of the other people on the board, each with their name. */
const PeerCursors = ({ peers, viewport: v }: { peers: Peer[]; viewport: Viewport }) => (
    <div className="pointer-events-none absolute inset-0" style={{ zIndex: 42 }}>
        {peers.map(({ clientId, cursor, color, name }) => cursor && (
            <div
                key={clientId}
                className="absolute left-0 top-0 transition-transform duration-75 ease-linear"
                style={{ transform: `translate(${cursor.x * v.zoom + v.x}px, ${cursor.y * v.zoom + v.y}px)` }}
            >
                <svg width="18" height="20" viewBox="0 0 18 20" aria-hidden="true">
                    <path d="M2 1.5 L15.5 9.5 L9 11 L6 17.5 Z" fill={color} stroke="#fff" strokeWidth="1.5" strokeLinejoin="round" />
                </svg>
                <span className="absolute left-3.5 top-4 max-w-[10rem] truncate rounded px-1.5 py-0.5 text-xs text-white" style={{ background: color }}>
                    {name}
                </span>
            </div>
        ))}
    </div>
);

export default PeerCursors;
