import { Bounds, SceneObject, ShapeObject } from '../tools/types';
import { CANVAS_BG_LIGHT, SHAPE_TEXT_PADDING, SHAPE_TEXT_SIZE, TEXT_LINE_HEIGHT } from '../ui';
import { labelShare } from '../layers/labelLayout';
import { boundsOf, centerOf, cssFont, edgeLabelBounds, frameOf, measureText, unionBounds } from './geometry';
import { edgeInk, InkPath, seedOf, shapeInk, straightInk, strokeInk } from './ink';

const PADDING = 24;
/** Browsers refuse larger canvases (iOS Safari has the lowest limit). */
const MAX_PIXELS = 16_000_000;

const esc = (s: string) => s
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const inkSvg = (paths: InkPath[]) => paths.map(p =>
    `<path d="${p.d}" fill="${esc(p.fill ?? 'none')}" stroke="${esc(p.stroke ?? 'none')}"` +
    (p.strokeWidth ? ` stroke-width="${Number(p.strokeWidth)}"` : '') +
    (p.dash ? ` stroke-dasharray="${p.dash}"` : '') +
    ' stroke-linecap="round" stroke-linejoin="round"/>').join('');

/** Breaks text into lines that fit, at spaces where there are any and between characters otherwise. */
const wrapText = (text: string, width: number, font: string): string[] => text.split('\n').flatMap(line => {
    const out: string[] = [];
    let current = '';
    // Latin words stay whole; every other character can start a line
    for (const token of line.match(/[\w'’.,!?:;-]+\s*|\s+|[^\w\s]\s*/gu) ?? []) {
        if (measureText((current + token).trimEnd(), font) <= width) {
            current += token;
            continue;
        }
        if (current) out.push(current);
        current = '';
        for (const ch of token) {
            if (current && measureText((current + ch).trimEnd(), font) > width) {
                out.push(current);
                current = '';
            }
            current += ch;
        }
    }
    return [...out, current];
});

interface TextBlock {
    lines: string[];
    box: Bounds;
    align: 'left' | 'center' | 'right';
    fontSize: number;
    color: string;
    fontFamily?: string;
    fontWeight?: string;
    fontStyle?: string;
    textDecoration?: string;
}

/** Lines of text, centred vertically in their box. */
const textSvg = ({ lines, box, align, fontSize, color, ...f }: TextBlock) => {
    const x = align === 'left' ? box.x : align === 'right' ? box.x + box.width : box.x + box.width / 2;
    const anchor = align === 'left' ? 'start' : align === 'right' ? 'end' : 'middle';
    const lineHeight = fontSize * TEXT_LINE_HEIGHT;
    const top = box.y + (box.height - lines.length * lineHeight) / 2;
    const spans = lines.map((l, i) =>
        `<tspan x="${x}" y="${top + i * lineHeight + lineHeight / 2 + fontSize * 0.35}">${esc(l) || ' '}</tspan>`).join('');
    return `<text xml:space="preserve" text-anchor="${anchor}" font-family="${esc(f.fontFamily || 'sans-serif')}" font-size="${fontSize}"` +
        ` font-weight="${esc(f.fontWeight || 'normal')}" font-style="${esc(f.fontStyle || 'normal')}"` +
        ` text-decoration="${esc(f.textDecoration || 'none')}" fill="${esc(color)}">${spans}</text>`;
};

const shapeSvg = (o: ShapeObject): string => {
    const d = o.data;
    const f = frameOf(o)!;
    const seed = seedOf(o.id);
    if (d.type === 'line') {
        const ink = inkSvg(straightInk({ ...d, dx: d.dimensions.width, dy: d.dimensions.height, seed }));
        return `<g transform="translate(${d.position.x} ${d.position.y})">${ink}</g>`;
    }
    const ink = inkSvg(shapeInk({ ...d, kind: d.type === 'circle' ? 'ellipse' : d.type, width: f.width, height: f.height, seed }));
    let label = '';
    if (d.text?.trim()) {
        const fontSize = d.fontSize || SHAPE_TEXT_SIZE;
        const share = labelShare(d.type);
        const width = Math.max(1, f.width * share - SHAPE_TEXT_PADDING * 2);
        const box = { x: (f.width - width) / 2, y: 0, width, height: f.height };
        const lines = wrapText(d.text, width, cssFont({ ...d, fontSize }));
        label = textSvg({ ...d, lines, box, align: d.textAlign || 'center', fontSize, color: d.color || '#000000' });
    }
    return `<g transform="translate(${f.x} ${f.y})">${ink}${label}</g>`;
};

const toDataUrl = async (src: string): Promise<string | null> => {
    try {
        const res = await fetch(src);
        if (!res.ok) return null;
        const blob = await res.blob();
        return await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result as string);
            reader.onerror = () => reject(reader.error);
            reader.readAsDataURL(blob);
        });
    } catch {
        return null;
    }
};

/** A note or an embedded view: a card with its name and, for notes, the start of its text. */
const cardSvg = (f: Bounds, title: string, body: string) => {
    const pad = 20;
    const width = f.width - pad * 2;
    const heading = wrapText(title, width, 'bold 18px sans-serif').slice(0, 2);
    const headingHeight = heading.length * 18 * TEXT_LINE_HEIGHT;
    const room = Math.max(0, Math.floor((f.height - pad * 2 - headingHeight - 8) / (14 * TEXT_LINE_HEIGHT)));
    const lines = body ? wrapText(body, width, '14px sans-serif').slice(0, room) : [];
    const box = (y: number, height: number) => ({ x: f.x + pad, y, width, height });
    return `<rect x="${f.x}" y="${f.y}" width="${f.width}" height="${f.height}" rx="8" fill="#ffffff" stroke="#e5e5e5"/>` +
        textSvg({
            lines: heading, box: lines.length ? box(f.y + pad, headingHeight) : box(f.y, f.height),
            align: lines.length ? 'left' : 'center', fontSize: 18, fontWeight: 'bold', color: '#1e1e1e',
        }) +
        (lines.length ? textSvg({
            lines, box: box(f.y + pad + headingHeight + 8, lines.length * 14 * TEXT_LINE_HEIGHT), align: 'left', fontSize: 14, color: '#525252',
        }) : '');
};

const objectSvg = async (o: SceneObject, noteText: (id: string) => string): Promise<string> => {
    const f = frameOf(o);
    if (!f) return '';
    switch (o.type) {
        case 'shape': return shapeSvg(o);
        case 'stroke': return `<g transform="translate(${f.x} ${f.y})">${inkSvg(strokeInk(o.data, f))}</g>`;
        case 'whiteboard_text':
            return textSvg({ ...o.data, lines: o.data.text.split('\n'), box: f, align: o.data.textAlign || 'left', fontSize: o.data.fontSize || 16, color: o.data.color || '#000000' });
        case 'whiteboard_edge': {
            const b = edgeLabelBounds(o);
            const fontSize = o.data.fontSize || SHAPE_TEXT_SIZE;
            return inkSvg(edgeInk(o.data, seedOf(o.id))) + (b
                ? `<rect x="${b.x}" y="${b.y}" width="${b.width}" height="${b.height}" rx="4" fill="${CANVAS_BG_LIGHT}"/>` +
                  textSvg({ lines: o.data.text!.trim().split('\n'), box: b, align: 'center', fontSize, color: o.data.color || '#000000' })
                : '');
        }
        case 'image': {
            const href = await toDataUrl(o.data.src);
            return href
                ? `<image x="${f.x}" y="${f.y}" width="${f.width}" height="${f.height}" preserveAspectRatio="none" href="${href}"/>`
                : cardSvg(f, o.data.name ?? '', '');
        }
        case 'whiteboard_note': return cardSvg(f, o.name ?? '', noteText(o.id));
        case 'whiteboard_view': return cardSvg(f, o.name ?? '', '');
    }
};

/** The objects (bottom first) as one self-contained SVG file; null when there is nothing to draw. */
export const sceneToSvg = async (objects: SceneObject[], noteText: (id: string) => string): Promise<{ svg: string; width: number; height: number } | null> => {
    const all = unionBounds(objects.flatMap(o => {
        const label = o.type === 'whiteboard_edge' ? edgeLabelBounds(o) : null;
        return [boundsOf(o), label].filter((b): b is Bounds => !!b);
    }));
    if (!all) return null;
    const x = Math.floor(all.x - PADDING);
    const y = Math.floor(all.y - PADDING);
    const width = Math.ceil(all.width + PADDING * 2);
    const height = Math.ceil(all.height + PADDING * 2);
    const parts = await Promise.all(objects.map(async o => {
        const f = frameOf(o);
        const c = f && centerOf(f);
        const attrs = (f?.angle ? ` transform="rotate(${(f.angle * 180) / Math.PI} ${c!.x} ${c!.y})"` : '') +
            (o.data.opacity !== undefined && o.data.opacity !== 100 ? ` opacity="${o.data.opacity / 100}"` : '');
        const svg = await objectSvg(o, noteText);
        return attrs ? `<g${attrs}>${svg}</g>` : svg;
    }));
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${x} ${y} ${width} ${height}">` +
        `<rect x="${x}" y="${y}" width="${width}" height="${height}" fill="${CANVAS_BG_LIGHT}"/>${parts.join('')}</svg>`;
    return { svg, width, height };
};

export const svgToPng = async ({ svg, width, height }: { svg: string; width: number; height: number }): Promise<Blob> => {
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    try {
        const img = new Image();
        await new Promise((resolve, reject) => {
            img.onload = resolve;
            img.onerror = reject;
            img.src = url;
        });
        const scale = Math.min(2, Math.sqrt(MAX_PIXELS / (width * height)), 8192 / Math.max(width, height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(width * scale));
        canvas.height = Math.max(1, Math.round(height * scale));
        canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
        return await new Promise((resolve, reject) => canvas.toBlob(b => (b ? resolve(b) : reject(new Error('empty image'))), 'image/png'));
    } finally {
        URL.revokeObjectURL(url);
    }
};

export const download = (blob: Blob, name: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
};
