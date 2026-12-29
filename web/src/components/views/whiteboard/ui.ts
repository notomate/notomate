/**
 * Shared styling for the whiteboard's floating UI "islands" (toolbar, property
 * panel, zoom controls, menus). A hairline ring plus a soft drop shadow instead
 * of a hard border keeps the chrome light over the canvas.
 */
export const ISLAND =
    'rounded-xl bg-white shadow-[0_0_0_1px_rgba(0,0,0,0.05),0_1px_3px_rgba(0,0,0,0.08),0_6px_20px_rgba(0,0,0,0.06)] ' +
    'dark:bg-neutral-800 dark:shadow-[0_0_0_1px_rgba(255,255,255,0.08),0_1px_3px_rgba(0,0,0,0.4),0_6px_20px_rgba(0,0,0,0.3)]';

/**
 * Applied to drawn content (strokes, shapes, text, arrows) so dark ink stays
 * legible on the dark canvas: invert lightness, then rotate hue back so colours
 * keep their identity. UI chrome and notes are left alone.
 */
export const INK = 'dark:[filter:invert(93%)_hue-rotate(180deg)]';

/** Corner radius of a rounded rectangle (world units): a subtle 15% of the short side, capped at 12. */
export const rectCornerRadius = (width: number, height: number) =>
    Math.min(12, Math.min(Math.abs(width), Math.abs(height)) * 0.15);

/** Default font size (world units) of a shape label. */
export const SHAPE_TEXT_SIZE = 16;

/** Inner padding (world units) between a shape's outline and its label. */
export const SHAPE_TEXT_PADDING = 8;

/** Line height of all text on the board (relative to the font size). */
export const TEXT_LINE_HEIGHT = 1.25;

/** Font size of a new text object. */
export const TEXT_SIZE = 24;

/** Canvas colour; arrow labels are drawn on it so the line doesn't run through them. */
export const CANVAS_BG = 'bg-[#f5f6f8] dark:bg-neutral-900';
export const CANVAS_BG_LIGHT = '#f5f6f8';

/** Square icon button used inside islands. */
export const ISLAND_BTN =
    'flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-neutral-700 transition-colors ' +
    'hover:bg-neutral-100 disabled:pointer-events-none disabled:opacity-40 ' +
    'dark:text-neutral-200 dark:hover:bg-neutral-700';

/** Active/pressed state for ISLAND_BTN and property buttons. */
export const ISLAND_BTN_ACTIVE =
    '!bg-primary !text-primary-foreground shadow-sm hover:!bg-primary-hover';

/** Default size (world units) of an embedded map / calendar card. */
export const VIEW_REF_SIZE = { width: 320, height: 120 };
