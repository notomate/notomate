import type { EventTimes } from '@/lib/event-times';

export type ViewType = 'map' | 'calendar' | 'kanban' | 'whiteboard' | 'spreadsheet' | 'tierlist';
export type ViewObjectType = 'calendar_slot' | 'map_marker' | 'kanban_column' | 'whiteboard_stroke' | 'whiteboard_shape' | 'whiteboard_text' | 'whiteboard_note' | 'whiteboard_view' | 'whiteboard_edge' | 'tier_card';

export interface ViewObject {
  id: string;
  view_id: string;
  name: string;
  type: ViewObjectType;
  data: string;
  created_at: string;
  created_by: string;
  updated_at: string;
  updated_by: string;
}

export interface CreateViewObjectRequest {
  name: string;
  type: ViewObjectType;
  data?: string;
}

export interface UpdateViewObjectRequest {
  name?: string;
  type?: ViewObjectType;
  data?: string;
}

// View data structures
export interface MapViewData {
  center?: {
    lat: number;
    lng: number;
  };
  zoom?: number;
}

export interface CalendarViewData {
  defaultYear?: number;
  defaultMonth?: number;
}

export interface KanbanViewData {
  // Array of column IDs in order
  columns?: string[];
}

export interface WhiteboardViewData {
  viewport?: {
    x: number;
    y: number;
    zoom: number;
  };
}

export interface SpreadsheetViewData {
  defaultSheet?: string;
  viewport?: {
    scrollLeft: number;
    scrollTop: number;
    zoomRatio: number;
  };
}

export interface Tier {
  id: string;
  name: string;
  color: string; // #rrggbb
}

export interface TierListViewData {
  // Best tier first; missing until the tiers are first customized
  tiers?: Tier[];
}

export interface View {
  id: string;
  workspace_id: string;
  note_id?: string;
  name: string;
  type: ViewType;
  data: string;
  visibility?: string;
  created_at: string;
  created_by: string;
  updated_at: string;
  updated_by: string;
  /** Notes embedding the view that the user may see; only on the view list. */
  notes?: { id: string; title: string }[];
}

export interface CreateViewRequest {
  note_id?: string;
  name: string;
  type: ViewType;
  data?: string;
  visibility?: string;
}

export interface UpdateViewRequest {
  name?: string;
  type?: ViewType;
  data?: string;
}

// View object data structures
export interface CalendarSlotData extends EventTimes {
  color?: string;
}

export interface MapMarkerData {
  lat: number;
  lng: number;
  color?: string;
}

export interface KanbanCardData {
  id: string;
  title: string;
}

export interface KanbanColumnData {
  color?: string; // Column header color
  items?: KanbanCardData[];
}

/** A tier list card; its title is the object's name. */
export interface TierCardData {
  tierId?: string; // undefined, or a tier that no longer exists = not ranked yet
  order: number; // position within the tier, may be fractional
  image?: string;
  note?: string;
}

// Whiteboard view data

/** Set on any whiteboard object's data. All optional: older objects have none of them. */
export interface WhiteboardObjectBase {
  /** Stacking order; undefined = by kind (shapes, then text and notes, then arrows). */
  z?: number;
  groupId?: string;
  /** Can't be selected, moved or erased until it is unlocked. */
  locked?: boolean;
  /** 0-100; undefined = 100. */
  opacity?: number;
  /** Clockwise rotation around the centre, in radians. */
  angle?: number;
}

export type WhiteboardStrokeStyle = 'solid' | 'dashed' | 'dotted';
export type WhiteboardFillStyle = 'solid' | 'hachure' | 'cross-hatch';

export interface WhiteboardStrokeData extends WhiteboardObjectBase {
  points: { x: number; y: number }[];
  color: string;
  width: number;
  /** Drawn as ink whose width follows the pen's speed; undefined = an even line. */
  freehand?: boolean;
}

export interface WhiteboardShapeData extends WhiteboardObjectBase {
  /** `circle` is the older form: `position` is the centre and `dimensions` a radius vector. */
  type: 'rectangle' | 'circle' | 'ellipse' | 'diamond' | 'line';
  position: { x: number; y: number };
  dimensions: { width: number; height: number };
  color: string;
  strokeWidth: number;
  filled?: boolean;
  /** Background fill; falls back to `color` when `filled` is set without it. */
  fillColor?: string;
  fillStyle?: WhiteboardFillStyle;
  strokeStyle?: WhiteboardStrokeStyle;
  /** Hand-drawn look: 0 or undefined = clean lines, 1 = sketchy, 2 = very sketchy. */
  roughness?: number;
  /** Rectangle and diamond corners; undefined = sharp (shapes created before this option). */
  roundness?: 'sharp' | 'round';
  /** Label centred inside a closed shape, drawn in the stroke colour. */
  text?: string;
  fontSize?: number;
  fontFamily?: 'sans-serif' | 'serif' | 'monospace';
  fontWeight?: 'normal' | 'bold';
  fontStyle?: 'normal' | 'italic';
  textDecoration?: 'none' | 'underline';
  textAlign?: 'left' | 'center' | 'right';
}

/** Font settings shared by text objects and shape labels. */
export type WhiteboardTextStyle = Pick<WhiteboardTextData, 'fontSize' | 'fontFamily' | 'fontWeight' | 'fontStyle' | 'textDecoration' | 'textAlign'>;

export interface WhiteboardTextData extends WhiteboardObjectBase {
  position: { x: number; y: number };
  text: string;
  color: string;
  fontSize: number;
  fontFamily?: 'sans-serif' | 'serif' | 'monospace';
  fontWeight?: 'normal' | 'bold';
  fontStyle?: 'normal' | 'italic';
  textDecoration?: 'none' | 'underline';
  textAlign?: 'left' | 'center' | 'right';
}

export interface WhiteboardNoteData extends WhiteboardObjectBase {
  /** The note shown; missing on cards added before it was saved, which show only their name. */
  noteId?: string;
  position: { x: number; y: number };
  width?: number;
  height?: number;
  /** Shows the note's creator and time on the card; undefined = hidden. */
  showMeta?: boolean;
}

/** An uploaded picture placed on the board (stored as a canvas object). */
export interface WhiteboardImageData extends WhiteboardObjectBase {
  position: { x: number; y: number };
  dimensions: { width: number; height: number };
  src: string;
  name?: string;
}

export interface WhiteboardViewRefData extends WhiteboardObjectBase {
  position: { x: number; y: number };
  viewId: string;
  viewType?: ViewType;
  width?: number;
  height?: number;
}

export type ConnectionPointType = 'top' | 'bottom' | 'left' | 'right';

export interface WhiteboardEdgeData extends WhiteboardObjectBase {
  startObjectId: string | null;
  endObjectId: string | null;
  startConnectionPoint: ConnectionPointType | null;
  endConnectionPoint: ConnectionPointType | null;
  /** Side each end faces when its object is rotated; undefined = the connection point itself. */
  startSide?: ConnectionPointType;
  endSide?: ConnectionPointType;
  startPoint: { x: number; y: number };
  endPoint: { x: number; y: number };
  curveType: 'straight' | 'bezier' | 'elbow';
  /** Elbow corners; undefined = sharp (edges created before this option). */
  roundness?: 'sharp' | 'round';
  arrowType: 'none' | 'end' | 'start' | 'both';
  lineStyle: WhiteboardStrokeStyle;
  color: string;
  strokeWidth: number;
  roughness?: number;
  /** Label in the middle of the arrow. */
  text?: string;
  fontSize?: number;
}

// FortuneSheet 單元格數據結構
export interface SpreadsheetCellData {
  v?: string | number | boolean;  // 原始值
  m?: string;                      // 顯示值
  ct?: {                           // 單元格類型
    fa: string;                    // 格式
    t: string;                     // 類型
  };
  bg?: string;                     // 背景色
  fc?: string;                     // 字體顏色
  bl?: number;                     // 粗體
  it?: number;                     // 斜體
  fs?: number;                     // 字體大小
  ff?: string;                     // 字體
  ht?: number;                     // 水平對齊
  vt?: number;                     // 垂直對齊
  mc?: {                           // 合併單元格
    r: number;
    c: number;
    rs: number;
    cs: number;
  };
  f?: string;                      // 公式
}

// FortuneSheet 工作表結構
export interface SpreadsheetSheetData {
  id: string;
  name: string;
  order: number;
  status?: number;
  row?: number;
  column?: number;
  celldata?: Array<{ r: number; c: number; v: SpreadsheetCellData }>;
  config?: {
    merge?: Record<string, { r: number; c: number; rs: number; cs: number }>;
    rowlen?: Record<string, number>;
    columnlen?: Record<string, number>;
    rowhidden?: Record<string, number>;
    colhidden?: Record<string, number>;
    borderInfo?: unknown[];
  };
  frozen?: {
    type?: string;
    range?: { row_focus: number; column_focus: number };
  };
}

// FortuneSheet 操作結構 (用於協作同步)
export interface SpreadsheetOp {
  op: string;
  id: string;         // 工作表 ID
  path: unknown[];    // 變更路徑
  value: unknown;     // 變更值
}
