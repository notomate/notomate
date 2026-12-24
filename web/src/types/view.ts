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
export interface CalendarSlotData {
  date: string; // YYYY-MM-DD format (start date)
  end_date?: string; // YYYY-MM-DD format (optional, for multi-day events)
  start_time?: string; // HH:MM format (optional, for timed events)
  end_time?: string; // HH:MM format (optional, for timed events)
  is_all_day?: boolean; // true for all-day events, false or undefined for timed events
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
export interface WhiteboardStrokeData {
  points: { x: number; y: number }[];
  color: string;
  width: number;
}

export interface WhiteboardShapeData {
  type: 'rectangle' | 'circle' | 'line';
  position: { x: number; y: number };
  dimensions: { width: number; height: number };
  color: string;
  strokeWidth: number;
  filled?: boolean;
  /** Background fill; falls back to `color` when `filled` is set without it. */
  fillColor?: string;
  /** Rectangle corners; undefined = sharp (shapes created before this option). */
  roundness?: 'sharp' | 'round';
  /** Label centred inside a rectangle or circle, drawn in the stroke colour. */
  text?: string;
  fontSize?: number;
  fontFamily?: 'sans-serif' | 'serif' | 'monospace';
  fontWeight?: 'normal' | 'bold';
  fontStyle?: 'normal' | 'italic';
  textDecoration?: 'none' | 'underline';
}

/** Font settings shared by text objects and shape labels. */
export type WhiteboardTextStyle = Pick<WhiteboardTextData, 'fontSize' | 'fontFamily' | 'fontWeight' | 'fontStyle' | 'textDecoration'>;

export interface WhiteboardTextData {
  position: { x: number; y: number };
  text: string;
  color: string;
  fontSize: number;
  fontFamily?: 'sans-serif' | 'serif' | 'monospace';
  fontWeight?: 'normal' | 'bold';
  fontStyle?: 'normal' | 'italic';
  textDecoration?: 'none' | 'underline';
}

export interface WhiteboardNoteData {
  /** The note shown; missing on cards added before it was saved, which show only their name. */
  noteId?: string;
  position: { x: number; y: number };
  width?: number;
  height?: number;
}

/** An uploaded picture placed on the board (stored as a canvas object). */
export interface WhiteboardImageData {
  position: { x: number; y: number };
  dimensions: { width: number; height: number };
  src: string;
  name?: string;
  groupId?: string;
}

export interface WhiteboardViewRefData {
  position: { x: number; y: number };
  viewId: string;
  viewType?: ViewType;
  width?: number;
  height?: number;
}

export type ConnectionPointType = 'top' | 'bottom' | 'left' | 'right';

export interface WhiteboardEdgeData {
  startObjectId: string | null;
  endObjectId: string | null;
  startConnectionPoint: ConnectionPointType | null;
  endConnectionPoint: ConnectionPointType | null;
  startPoint: { x: number; y: number };
  endPoint: { x: number; y: number };
  curveType: 'straight' | 'bezier' | 'elbow';
  /** Elbow corners; undefined = sharp (edges created before this option). */
  roundness?: 'sharp' | 'round';
  arrowType: 'none' | 'end' | 'start' | 'both';
  lineStyle: 'solid' | 'dashed' | 'dotted';
  color: string;
  strokeWidth: number;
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
