import { ReactNode, useState } from 'react';
import { Popover } from 'radix-ui';
import {
    AlignCenter, AlignCenterHorizontal, AlignCenterVertical, AlignEndHorizontal, AlignEndVertical, AlignHorizontalDistributeCenter, AlignLeft,
    AlignRight, AlignStartHorizontal, AlignStartVertical, AlignVerticalDistributeCenter, ArrowDown, ArrowDownToLine, ArrowUp, ArrowUpToLine,
    Bold, Circle, Copy, Diamond, Eye, EyeOff, Group, Italic, Lock, Minus, MoveHorizontal, MoveLeft, MoveRight, Square, Trash2, Underline, Ungroup,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ISLAND, INK } from './ui';
import { Style } from './objects/style';
import type { useActions } from './hooks/useActions';

export type ClosedShape = 'rectangle' | 'diamond' | 'ellipse';

/** What the panel offers for the current selection besides its style. */
export interface SelectionInfo {
    count: number;
    /** Number of separate things in it, a group counting as one. */
    units: number;
    canGroup: boolean;
    canUngroup: boolean;
    /** Kind of the first closed shape, if there is one. */
    shape: ClosedShape | null;
}

interface WhiteboardToolPropertiesProps {
    /** The options to show, with their current values. */
    style: Partial<Style>;
    onChange: (patch: Partial<Style>) => void;
    /** Null while a drawing tool is picked: the panel then sets what new objects look like. */
    selection: SelectionInfo | null;
    actions: ReturnType<typeof useActions>;
    /** Replaces the default right-edge placement (the single-column layout docks it at the bottom). */
    className?: string;
}

// --- Palettes ---

const STROKE_QUICK = ['#1e1e1e', '#e03131', '#2f9e44', '#1971c2', '#f08c00'];
const STROKE_FULL = [
    '#1e1e1e', '#495057', '#868e96', '#ced4da', '#ffffff',
    '#e03131', '#c2255c', '#9c36b5', '#6741d9', '#1971c2',
    '#0c8599', '#099268', '#2f9e44', '#f08c00', '#e8590c',
];
const BG_QUICK: (string | null)[] = [null, '#ffc9c9', '#b2f2bb', '#a5d8ff', '#ffec99'];
const BG_FULL: (string | null)[] = [
    null, '#f1f3f5', '#e9ecef', '#ced4da', '#ffffff',
    '#ffc9c9', '#fcc2d7', '#eebefa', '#d0bfff', '#a5d8ff',
    '#99e9f2', '#96f2d7', '#b2f2bb', '#ffec99', '#ffd8a8',
];

const STROKE_WIDTHS = [1, 2, 4, 8];
const FONT_SIZES = [
    { value: 16, label: 'S' },
    { value: 24, label: 'M' },
    { value: 32, label: 'L' },
    { value: 48, label: 'XL' },
];

const CHECKER = 'repeating-conic-gradient(#d4d4d4 0% 25%, #ffffff 0% 50%) 50% / 8px 8px';

/** Style of the selection, or of what the current tool will draw. Shows only what applies. */
const WhiteboardToolProperties = ({ style: s, onChange, selection, actions, className }: WhiteboardToolPropertiesProps) => {
    const { t } = useTranslation();

    return (
        <div
            role="region"
            aria-label={t('whiteboard.style')}
            className={`${ISLAND} overflow-y-auto p-3 ${className ?? 'absolute right-3 top-1/2 z-50 w-[13.25rem] max-h-[calc(100%-8.5rem)] -translate-y-1/2'}`}
        >
            <div className="flex flex-col gap-3.5">
                {selection?.shape && (
                    <Section label={t('whiteboard.shapeType')}>
                        <ButtonRow
                            value={selection.shape}
                            onChange={actions.convertShape}
                            options={[
                                { value: 'rectangle', title: t('whiteboard.rectangle'), icon: <Square size={15} /> },
                                { value: 'diamond', title: t('whiteboard.diamond'), icon: <Diamond size={15} /> },
                                { value: 'ellipse', title: t('whiteboard.circle'), icon: <Circle size={15} /> },
                            ]}
                        />
                    </Section>
                )}
                {s.color !== undefined && (
                    <Section label={t('whiteboard.stroke')}>
                        <ColorRow
                            quick={STROKE_QUICK}
                            full={STROKE_FULL}
                            value={s.color}
                            onChange={(c) => c && onChange({ color: c })}
                            customLabel={t('whiteboard.customColor')}
                            transparentLabel={t('whiteboard.transparent')}
                        />
                    </Section>
                )}
                {s.fill !== undefined && (
                    <Section label={t('whiteboard.background')}>
                        <ColorRow
                            quick={BG_QUICK}
                            full={BG_FULL}
                            value={s.fill}
                            onChange={(c) => onChange({ fill: c })}
                            customLabel={t('whiteboard.customColor')}
                            transparentLabel={t('whiteboard.transparent')}
                        />
                    </Section>
                )}
                {/* A transparent background has nothing to fill in */}
                {s.fill && s.fillStyle !== undefined && (
                    <Section label={t('whiteboard.fillStyle')}>
                        <ButtonRow
                            value={s.fillStyle}
                            onChange={(v) => onChange({ fillStyle: v })}
                            options={[
                                { value: 'hachure', title: t('whiteboard.hachure'), icon: <FillIcon lines="M3 8 L8 3 M3 14 L14 3 M9 15 L15 9" /> },
                                { value: 'cross-hatch', title: t('whiteboard.crossHatch'), icon: <FillIcon lines="M3 9 L9 3 M4 14 L14 4 M9 15 L15 9 M9 3 L15 9 M4 4 L14 14 M3 9 L9 15" /> },
                                { value: 'solid', title: t('whiteboard.solidFill'), icon: <FillIcon solid /> },
                            ]}
                        />
                    </Section>
                )}
                {s.strokeWidth !== undefined && (
                    <Section label={t('whiteboard.strokeWidth')}>
                        <ButtonRow
                            value={s.strokeWidth}
                            onChange={(w) => onChange({ strokeWidth: w })}
                            options={STROKE_WIDTHS.map((w) => ({ value: w, title: `${w}px`, icon: <LineIcon width={Math.min(6, 0.75 + w * 0.7)} /> }))}
                        />
                    </Section>
                )}
                {s.strokeStyle !== undefined && (
                    <Section label={t('whiteboard.lineStyle')}>
                        <ButtonRow
                            value={s.strokeStyle}
                            onChange={(v) => onChange({ strokeStyle: v })}
                            options={[
                                { value: 'solid', title: t('whiteboard.solid'), icon: <LineIcon /> },
                                { value: 'dashed', title: t('whiteboard.dashed'), icon: <LineIcon dash="4 3" /> },
                                { value: 'dotted', title: t('whiteboard.dotted'), icon: <LineIcon dash="0.5 3.5" /> },
                            ]}
                        />
                    </Section>
                )}
                {s.roughness !== undefined && (
                    <Section label={t('whiteboard.sloppiness')}>
                        <ButtonRow
                            value={s.roughness}
                            onChange={(v) => onChange({ roughness: v })}
                            options={[
                                { value: 0, title: t('whiteboard.clean'), icon: <PathIcon d="M3 12 C6 4 12 4 15 8" /> },
                                { value: 1, title: t('whiteboard.sketchy'), icon: <PathIcon d="M2.5 12 C5 5 7 5 8 9 S12 13 15.5 6" /> },
                                { value: 2, title: t('whiteboard.verySketchy'), icon: <PathIcon d="M2.5 11 C4 3 6 4 6.5 9 S9 15 10 9 S13 3 15.5 10 M3 13 C6 8 9 12 15 7" /> },
                            ]}
                        />
                    </Section>
                )}
                {s.roundness !== undefined && (
                    <Section label={t('whiteboard.edges')}>
                        <ButtonRow
                            value={s.roundness}
                            onChange={(r) => onChange({ roundness: r })}
                            options={[
                                { value: 'sharp', title: t('whiteboard.sharp'), icon: <PathIcon d="M4 14 V4 H14" /> },
                                { value: 'round', title: t('whiteboard.round'), icon: <PathIcon d="M4 14 V9 A5 5 0 0 1 9 4 H14" /> },
                            ]}
                        />
                    </Section>
                )}
                {s.curveType !== undefined && (
                    <Section label={t('whiteboard.curveType')}>
                        <ButtonRow
                            value={s.curveType}
                            onChange={(v) => onChange({ curveType: v })}
                            options={[
                                { value: 'straight', title: t('whiteboard.straight'), icon: <PathIcon d="M3 15 L15 3" /> },
                                { value: 'bezier', title: t('whiteboard.bezier'), icon: <PathIcon d="M3 15 C9 15 9 3 15 3" /> },
                                { value: 'elbow', title: t('whiteboard.elbow'), icon: <PathIcon d="M3 15 H9 V3 H15" /> },
                            ]}
                        />
                    </Section>
                )}
                {s.arrowType !== undefined && (
                    <Section label={t('whiteboard.arrowType')}>
                        <ButtonRow
                            value={s.arrowType}
                            onChange={(v) => onChange({ arrowType: v })}
                            options={[
                                { value: 'none', title: t('whiteboard.arrowNone'), icon: <Minus size={16} /> },
                                { value: 'end', title: t('whiteboard.arrowEnd'), icon: <MoveRight size={16} /> },
                                { value: 'start', title: t('whiteboard.arrowStart'), icon: <MoveLeft size={16} /> },
                                { value: 'both', title: t('whiteboard.arrowBoth'), icon: <MoveHorizontal size={16} /> },
                            ]}
                        />
                    </Section>
                )}
                {s.fontFamily !== undefined && (
                    <Section label={t('whiteboard.fontFamily')}>
                        <ButtonRow
                            value={s.fontFamily}
                            onChange={(v) => onChange({ fontFamily: v })}
                            options={[
                                { value: 'sans-serif', title: t('whiteboard.sansSerif'), icon: <span className="font-sans text-sm">Aa</span> },
                                { value: 'serif', title: t('whiteboard.serif'), icon: <span className="font-serif text-sm">Aa</span> },
                                { value: 'monospace', title: t('whiteboard.monospace'), icon: <span className="font-mono text-sm">Aa</span> },
                            ]}
                        />
                    </Section>
                )}
                {s.fontSize !== undefined && (
                    <Section label={t('whiteboard.fontSize')}>
                        <ButtonRow
                            value={s.fontSize}
                            onChange={(v) => onChange({ fontSize: v })}
                            options={FONT_SIZES.map((f) => ({
                                value: f.value,
                                title: `${f.value}px`,
                                icon: <span className="text-xs font-medium">{f.label}</span>,
                            }))}
                        />
                    </Section>
                )}
                {s.fontWeight !== undefined && (
                    <Section label={t('whiteboard.textStyle')}>
                        <div className="flex gap-1">
                            <PropButton
                                active={s.fontWeight === 'bold'}
                                onClick={() => onChange({ fontWeight: s.fontWeight === 'bold' ? 'normal' : 'bold' })}
                                title={t('whiteboard.bold')}
                            >
                                <Bold size={15} />
                            </PropButton>
                            <PropButton
                                active={s.fontStyle === 'italic'}
                                onClick={() => onChange({ fontStyle: s.fontStyle === 'italic' ? 'normal' : 'italic' })}
                                title={t('whiteboard.italic')}
                            >
                                <Italic size={15} />
                            </PropButton>
                            <PropButton
                                active={s.textDecoration === 'underline'}
                                onClick={() => onChange({ textDecoration: s.textDecoration === 'underline' ? 'none' : 'underline' })}
                                title={t('whiteboard.underline')}
                            >
                                <Underline size={15} />
                            </PropButton>
                        </div>
                    </Section>
                )}
                {s.textAlign !== undefined && (
                    <Section label={t('whiteboard.textAlign')}>
                        <ButtonRow
                            value={s.textAlign}
                            onChange={(v) => onChange({ textAlign: v })}
                            options={[
                                { value: 'left', title: t('whiteboard.alignLeft'), icon: <AlignLeft size={15} /> },
                                { value: 'center', title: t('whiteboard.alignCenter'), icon: <AlignCenter size={15} /> },
                                { value: 'right', title: t('whiteboard.alignRight'), icon: <AlignRight size={15} /> },
                            ]}
                        />
                    </Section>
                )}
                {s.showMeta !== undefined && (
                    <Section label={t('whiteboard.noteMeta')}>
                        <ButtonRow
                            value={s.showMeta ? 'show' : 'hide'}
                            onChange={(v) => onChange({ showMeta: v === 'show' })}
                            options={[
                                { value: 'hide', title: t('whiteboard.hide'), icon: <EyeOff size={15} /> },
                                { value: 'show', title: t('whiteboard.show'), icon: <Eye size={15} /> },
                            ]}
                        />
                    </Section>
                )}
                {s.opacity !== undefined && (
                    <Section label={`${t('whiteboard.opacity')} ${s.opacity}%`}>
                        <input
                            type="range"
                            min={10}
                            max={100}
                            step={10}
                            value={s.opacity}
                            onChange={(e) => onChange({ opacity: Number(e.target.value) })}
                            aria-label={t('whiteboard.opacity')}
                            className="h-5 w-full cursor-pointer accent-primary"
                        />
                    </Section>
                )}

                {selection && (
                    <>
                        <Section label={t('whiteboard.layers')}>
                            <div className="flex gap-1">
                                <PropButton onClick={() => actions.order('back')} title={`${t('whiteboard.sendToBack')} (Ctrl Shift [)`}><ArrowDownToLine size={15} /></PropButton>
                                <PropButton onClick={() => actions.order('backward')} title={`${t('whiteboard.sendBackward')} (Ctrl [)`}><ArrowDown size={15} /></PropButton>
                                <PropButton onClick={() => actions.order('forward')} title={`${t('whiteboard.bringForward')} (Ctrl ])`}><ArrowUp size={15} /></PropButton>
                                <PropButton onClick={() => actions.order('front')} title={`${t('whiteboard.bringToFront')} (Ctrl Shift ])`}><ArrowUpToLine size={15} /></PropButton>
                            </div>
                        </Section>
                        {selection.units > 1 && (
                            <Section label={t('whiteboard.align')}>
                                <div className="flex flex-wrap gap-1">
                                    <PropButton onClick={() => actions.align('left')} title={t('whiteboard.alignLeft')}><AlignStartVertical size={15} /></PropButton>
                                    <PropButton onClick={() => actions.align('centerX')} title={t('whiteboard.alignCenter')}><AlignCenterVertical size={15} /></PropButton>
                                    <PropButton onClick={() => actions.align('right')} title={t('whiteboard.alignRight')}><AlignEndVertical size={15} /></PropButton>
                                    {selection.units > 2 && (
                                        <PropButton onClick={() => actions.distribute('x')} title={t('whiteboard.distributeX')}><AlignHorizontalDistributeCenter size={15} /></PropButton>
                                    )}
                                </div>
                                <div className="flex flex-wrap gap-1">
                                    <PropButton onClick={() => actions.align('top')} title={t('whiteboard.alignTop')}><AlignStartHorizontal size={15} /></PropButton>
                                    <PropButton onClick={() => actions.align('centerY')} title={t('whiteboard.alignMiddle')}><AlignCenterHorizontal size={15} /></PropButton>
                                    <PropButton onClick={() => actions.align('bottom')} title={t('whiteboard.alignBottom')}><AlignEndHorizontal size={15} /></PropButton>
                                    {selection.units > 2 && (
                                        <PropButton onClick={() => actions.distribute('y')} title={t('whiteboard.distributeY')}><AlignVerticalDistributeCenter size={15} /></PropButton>
                                    )}
                                </div>
                            </Section>
                        )}
                        <Section label={t('whiteboard.actions')}>
                            <div className="flex flex-wrap gap-1">
                                <PropButton onClick={actions.duplicate} title={`${t('whiteboard.duplicate')} (Ctrl D)`}><Copy size={15} /></PropButton>
                                <PropButton onClick={actions.remove} title={`${t('whiteboard.delete')} (Del)`} danger><Trash2 size={15} /></PropButton>
                                <PropButton onClick={actions.toggleLock} title={`${t('whiteboard.lock')} (Ctrl Shift L)`}><Lock size={15} /></PropButton>
                                {selection.canGroup && <PropButton onClick={actions.group} title={`${t('whiteboard.group')} (Ctrl G)`}><Group size={15} /></PropButton>}
                                {selection.canUngroup && <PropButton onClick={actions.ungroup} title={`${t('whiteboard.ungroup')} (Ctrl Shift G)`}><Ungroup size={15} /></PropButton>}
                            </div>
                        </Section>
                    </>
                )}
            </div>
        </div>
    );
};

// --- Building blocks ---

const Section = ({ label, children }: { label: string; children: ReactNode }) => (
    <div className="flex flex-col gap-1.5">
        <div className="text-xs text-neutral-500 dark:text-neutral-400">{label}</div>
        {children}
    </div>
);

const PropButton = ({
    active,
    onClick,
    title,
    danger = false,
    children,
}: {
    /** Whether the option is on; leave out for a button that just does something. */
    active?: boolean;
    onClick: () => void;
    title: string;
    danger?: boolean;
    children: ReactNode;
}) => (
    <button
        type="button"
        onClick={onClick}
        title={title}
        aria-label={title}
        aria-pressed={active}
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md transition-colors ${
            active
                ? 'bg-primary-light text-primary ring-1 ring-primary dark:text-primary-300'
                : danger
                    ? 'bg-neutral-100 text-neutral-700 hover:bg-red-50 hover:text-red-600 dark:bg-neutral-700 dark:text-neutral-200 dark:hover:bg-red-900/40 dark:hover:text-red-400'
                    : 'bg-neutral-100 text-neutral-700 hover:bg-neutral-200 dark:bg-neutral-700 dark:text-neutral-200 dark:hover:bg-neutral-600'
        }`}
    >
        {children}
    </button>
);

function ButtonRow<T extends string | number>({
    value,
    onChange,
    options,
}: {
    value: T | undefined;
    onChange: (value: T) => void;
    options: { value: T; title: string; icon: ReactNode }[];
}) {
    return (
        <div className="flex flex-wrap gap-1">
            {options.map((opt) => (
                <PropButton key={String(opt.value)} active={value === opt.value} onClick={() => onChange(opt.value)} title={opt.title}>
                    {opt.icon}
                </PropButton>
            ))}
        </div>
    );
}

const Swatch = ({
    color,
    active,
    onClick,
    title,
    size = 'h-6 w-6',
}: {
    color: string | null;
    active: boolean;
    onClick: () => void;
    title: string;
    size?: string;
}) => (
    <button
        type="button"
        onClick={onClick}
        title={title}
        aria-label={title}
        aria-pressed={active}
        className={`${size} shrink-0 overflow-hidden rounded-md border border-black/10 transition-transform hover:scale-110 dark:border-white/15 ${
            active ? 'ring-2 ring-primary ring-offset-1 ring-offset-white dark:ring-offset-neutral-800' : ''
        }`}
    >
        {/* Fill gets the canvas's dark-mode ink filter so swatches match what is drawn */}
        <span className={`block h-full w-full ${color ? INK : ''}`} style={{ background: color ?? CHECKER }} />
    </button>
);

const sameColor = (a: string | null, b: string | null) => (a ?? '').toLowerCase() === (b ?? '').toLowerCase();

/** Quick swatches + a "current colour" button that opens the full palette. */
const ColorRow = ({
    quick,
    full,
    value,
    onChange,
    customLabel,
    transparentLabel,
}: {
    quick: (string | null)[];
    full: (string | null)[];
    value: string | null;
    onChange: (color: string | null) => void;
    customLabel: string;
    transparentLabel: string;
}) => {
    const [open, setOpen] = useState(false);
    const [hex, setHex] = useState('');
    const titleOf = (c: string | null) => c ?? transparentLabel;

    return (
        <div className="flex items-center gap-1.5">
            {quick.map((c) => (
                <Swatch key={c ?? 'none'} color={c} active={sameColor(c, value)} onClick={() => onChange(c)} title={titleOf(c)} />
            ))}
            <div className="mx-0.5 h-5 w-px bg-neutral-200 dark:bg-neutral-700" />
            <Popover.Root
                open={open}
                onOpenChange={(o) => {
                    setOpen(o);
                    if (o) setHex((value ?? '').replace('#', ''));
                }}
            >
                <Popover.Trigger asChild>
                    <button
                        type="button"
                        title={customLabel}
                        aria-label={customLabel}
                        className="h-7 w-7 shrink-0 overflow-hidden rounded-md border border-black/10 shadow-sm transition-transform hover:scale-105 dark:border-white/15"
                    >
                        <span className={`block h-full w-full ${value ? INK : ''}`} style={{ background: value ?? CHECKER }} />
                    </button>
                </Popover.Trigger>
                <Popover.Portal>
                    <Popover.Content
                        side="right"
                        align="start"
                        sideOffset={14}
                        collisionPadding={12}
                        className={`${ISLAND} z-popover w-[11.5rem] p-3`}
                    >
                        <div className="grid grid-cols-[repeat(5,1.75rem)] gap-1.5">
                            {full.map((c) => (
                                <Swatch
                                    key={c ?? 'none'}
                                    color={c}
                                    active={sameColor(c, value)}
                                    onClick={() => {
                                        onChange(c);
                                        setOpen(false);
                                    }}
                                    title={titleOf(c)}
                                    size="h-7 w-7"
                                />
                            ))}
                        </div>
                        <div className="mt-3 flex items-center gap-1.5">
                            <div className="flex h-8 min-w-0 flex-1 items-center rounded-md border border-neutral-200 bg-white px-2 text-sm focus-within:border-primary dark:border-neutral-600 dark:bg-neutral-900">
                                <span className="text-neutral-400">#</span>
                                <input
                                    value={hex}
                                    onChange={(e) => {
                                        const v = e.target.value.replace(/[^0-9a-fA-F]/g, '').slice(0, 6);
                                        setHex(v);
                                        if (v.length === 6 || v.length === 3) onChange(`#${v.toLowerCase()}`);
                                    }}
                                    className="min-w-0 flex-1 bg-transparent pl-1 font-mono text-neutral-900 outline-none dark:text-neutral-100"
                                    aria-label="Hex"
                                />
                            </div>
                            <label
                                title={customLabel}
                                className="relative h-8 w-8 shrink-0 cursor-pointer overflow-hidden rounded-md border border-black/10 dark:border-white/15"
                                style={{ background: 'conic-gradient(#e03131, #f08c00, #ffec99, #2f9e44, #1971c2, #9c36b5, #e03131)' }}
                            >
                                <input
                                    type="color"
                                    value={value && /^#[0-9a-f]{6}$/i.test(value) ? value : '#1e1e1e'}
                                    onChange={(e) => {
                                        onChange(e.target.value);
                                        setHex(e.target.value.replace('#', ''));
                                    }}
                                    className="absolute inset-0 cursor-pointer opacity-0"
                                    aria-label={customLabel}
                                />
                            </label>
                        </div>
                    </Popover.Content>
                </Popover.Portal>
            </Popover.Root>
        </div>
    );
};

const LineIcon = ({ dash, width = 2 }: { dash?: string; width?: number }) => (
    <svg width="18" height="18" viewBox="0 0 18 18">
        <line x1="3" y1="9" x2="15" y2="9" stroke="currentColor" strokeWidth={width} strokeLinecap="round" strokeDasharray={dash} />
    </svg>
);

const FillIcon = ({ lines, solid = false }: { lines?: string; solid?: boolean }) => (
    <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor">
        <rect x="2.5" y="2.5" width="13" height="13" rx="2.5" strokeWidth="1.25" fill={solid ? 'currentColor' : 'none'} />
        {lines && <path d={lines} strokeWidth="1" />}
    </svg>
);

const PathIcon = ({ d }: { d: string }) => (
    <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
        <path d={d} stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
);

export default WhiteboardToolProperties;
