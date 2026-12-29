import { CSSProperties } from 'react';
import { InkPath } from '../objects/ink';

/** Paths drawn from the top-left corner of the parent; the parent may be smaller than the drawing. */
const InkSvg = ({ paths, style, className = '' }: { paths: InkPath[]; style?: CSSProperties; className?: string }) => (
    <svg className={`pointer-events-none absolute left-0 top-0 h-px w-px overflow-visible ${className}`} style={style} aria-hidden="true">
        {paths.map((p, i) => (
            <path
                key={i}
                d={p.d}
                fill={p.fill ?? 'none'}
                stroke={p.stroke ?? 'none'}
                strokeWidth={p.strokeWidth}
                strokeDasharray={p.dash}
                strokeLinecap="round"
                strokeLinejoin="round"
            />
        ))}
    </svg>
);

export default InkSvg;
