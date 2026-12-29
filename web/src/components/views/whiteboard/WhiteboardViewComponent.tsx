import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { PenLine, SlidersHorizontal } from 'lucide-react';
import { uploadFile } from '@/api/file';
import { useCurrentUserStore } from '@/stores/current-user';
import { useToastStore } from '@/stores/toast';
import { useIsLg } from '@/hooks/use-media-query';
import { parseSceneObject, useWhiteboardCollab } from '@/hooks/use-whiteboard-collab';
import Tooltip from '@/components/tooltip/Tooltip';
import WhiteboardToolbar from './WhiteboardToolbar';
import WhiteboardToolProperties, { SelectionInfo } from './WhiteboardToolProperties';
import WhiteboardShortcutsDialog from './WhiteboardShortcutsDialog';
import WhiteboardContextMenu from './WhiteboardContextMenu';
import WhiteboardControls from './WhiteboardControls';
import WhiteboardMenu from './WhiteboardMenu';
import AddElementDialog from './AddElementDialog';
import AddViewDialog from './AddViewDialog';
import SelectionHint from './SelectionHint';
import InlineTextEditor, { TextHolder } from './InlineTextEditor';
import { CANVAS_BG, ISLAND, ISLAND_BTN, ISLAND_BTN_ACTIVE } from './ui';
import {
    ImageObject, ObjectTool, Point, Scene, SceneObject, ShapeTool, TOOL_NUMBERS, TOOL_SHORTCUTS, Tool,
    generateId, isObjectTool, isShapeTool, withData,
} from './tools/types';
import { useViewport } from './hooks/useViewport';
import { useScene } from './hooks/useScene';
import { PointerInfo, useGestures } from './hooks/useGestures';
import { useActions } from './hooks/useActions';
import { usePresence } from './hooks/usePresence';
import { boundsOf, boundsOfAll, hitTest, isLinear } from './objects/geometry';
import { countUnits } from './objects/arrange';
import { newText } from './objects/create';
import { download, sceneToSvg, svgToPng } from './objects/exportScene';
import { expandToGroups, getGroupId, selectedGroupId } from './objects/groups';
import { selectionHandles } from './objects/handles';
import { sortScene, topZ } from './objects/order';
import { Style, loadStyle, readStyle, saveStyle, toolKeys } from './objects/style';
import BackgroundLayer from './layers/BackgroundLayer';
import SceneLayer from './layers/SceneLayer';
import OverlayLayer from './layers/OverlayLayer';
import PeerCursors from './layers/PeerCursors';

/** Keys pressed in a field, a dialog or a menu are not meant for the board. */
const isElsewhere = (target: EventTarget | null) => {
    const el = target instanceof HTMLElement ? target : null;
    return !!el && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName) || !!el.closest('[role=dialog], [role=menu]'));
};

const canHoldText = (o: SceneObject | null | undefined): o is TextHolder =>
    !!o && !o.data.locked && (o.type === 'whiteboard_text' || o.type === 'whiteboard_edge' || (o.type === 'shape' && o.data.type !== 'line'));

const SNAP_KEY = 'whiteboard-snapping';
const NO_IDS: string[] = [];

interface WhiteboardViewComponentProps {
    view?: { name?: string };
    isPublic?: boolean;
    readOnly?: boolean;
    workspaceId?: string;
    viewId?: string;
    initialCanvasObjects?: Record<string, unknown>;
    initialViewObjects?: Record<string, unknown>;
    disableWebSocket?: boolean;
}

const WhiteboardViewComponent = ({
    view,
    isPublic = false,
    readOnly = false,
    workspaceId,
    viewId,
    initialCanvasObjects,
    initialViewObjects,
    disableWebSocket = false,
}: WhiteboardViewComponentProps) => {
    const isReadOnly = isPublic || readOnly;
    const { t } = useTranslation();
    const { addToast } = useToastStore();
    const user = useCurrentUserStore(s => s.user);
    // Single-column layout (below lg): chrome hugs the top and bottom edges, the middle stays clear
    const isCompact = !useIsLg();

    const collab = useWhiteboardCollab({
        viewId: viewId || '',
        workspaceId: workspaceId || '',
        enabled: !disableWebSocket && !!viewId && (isPublic || !!workspaceId),
        isPublic,
    });
    const { provider, isConnected, isInitialized, apply, undo, redo, canUndo, canRedo } = collab;

    const initialScene = useMemo((): Scene | null => {
        if (!initialCanvasObjects && !initialViewObjects) return null;
        const scene: Scene = new Map();
        Object.entries({ ...initialCanvasObjects, ...initialViewObjects }).forEach(([id, value]) => {
            const o = parseSceneObject(value);
            if (o) scene.set(id, o);
        });
        return scene;
    }, [initialCanvasObjects, initialViewObjects]);

    const isReady = isInitialized || !!initialScene || disableWebSocket;
    const board = useScene(isInitialized ? collab.scene : initialScene, apply);
    const { scene, sceneRef, setNoteHeight } = board;

    const containerRef = useRef<HTMLDivElement>(null);
    // The transparent layer that takes all pointer input
    const [surface, setSurface] = useState<HTMLDivElement | null>(null);

    const { viewport, viewportRef, setViewport, zoomBy, resetZoom, panBy, fit, wasSaved } = useViewport({
        containerRef,
        storageKey: !isReadOnly && viewId ? `whiteboard-viewport:${viewId}` : null,
    });

    // --- State ---

    const [tool, setTool] = useState<Tool>('select');
    const [keepTool, setKeepTool] = useState(false);
    // Last shape / object picked in the toolbox sub-menus
    const [lastShapeTool, setLastShapeTool] = useState<ShapeTool>('rectangle');
    const [lastObjectTool, setLastObjectTool] = useState<ObjectTool>('note');
    const [style, setStyle] = useState<Style>(loadStyle);
    const [selection, setSelectedIds] = useState<string[]>(NO_IDS);
    const [isLocked, setIsLocked] = useState(false);
    const [snapping, setSnapping] = useState(() => localStorage.getItem(SNAP_KEY) !== 'off');
    const [isSpacePressed, setIsSpacePressed] = useState(false);
    // Text being edited in place. A new text object joins the board only once something is typed.
    const [editing, setEditing] = useState<{ id: string; draft: TextHolder | null } | null>(null);
    // In the single-column layout the property panel is opened on demand
    const [isPropsOpen, setIsPropsOpen] = useState(false);
    const [showShortcuts, setShowShortcuts] = useState(false);
    const [isAddingNote, setIsAddingNote] = useState(false);
    const [addingViewType, setAddingViewType] = useState<'map' | 'calendar' | null>(null);
    // Board position of the click that placed a note / view / image
    const [placeAt, setPlaceAt] = useState<Point>({ x: 100, y: 100 });
    const imageInputRef = useRef<HTMLInputElement>(null);

    /** Whether the board can be changed now. */
    const canEdit = !isReadOnly && !isLocked && isConnected;

    // Objects can go away under the selection: an undo, or someone else deleting them
    const selectedIds = useMemo(() => {
        const next = selection.filter(id => scene.has(id));
        return next.length === selection.length ? selection : next.length === 0 ? NO_IDS : next;
    }, [selection, scene]);
    const selectedObjects = useMemo(() => selectedIds.map(id => scene.get(id)!), [selectedIds, scene]);

    const pickTool = useCallback((next: Tool) => {
        setTool(next);
        if (next !== 'select' && next !== 'hand') setSelectedIds(NO_IDS);
        if (isShapeTool(next)) setLastShapeTool(next);
        if (isObjectTool(next)) setLastObjectTool(next);
    }, []);

    /** After placing something: back to Select with it selected, unless the tool is kept. */
    const placed = useCallback((id: string) => {
        if (keepTool) return;
        setTool('select');
        setSelectedIds([id]);
    }, [keepTool]);

    const { peers, sendCursor } = usePresence({ provider, user, enabled: !isReadOnly, selection: selectedIds });

    // --- Coordinates ---

    const toBoard = useCallback((client: Point): Point => {
        const r = containerRef.current?.getBoundingClientRect();
        const v = viewportRef.current;
        return { x: (client.x - (r?.left ?? 0) - v.x) / v.zoom, y: (client.y - (r?.top ?? 0) - v.y) / v.zoom };
    }, [viewportRef]);

    const visibleArea = useCallback(() => {
        const r = containerRef.current?.getBoundingClientRect();
        const v = viewportRef.current;
        return { x: -v.x / v.zoom, y: -v.y / v.zoom, width: (r?.width ?? 0) / v.zoom, height: (r?.height ?? 0) / v.zoom };
    }, [viewportRef]);

    const middle = useCallback((): Point => {
        const a = visibleArea();
        return { x: a.x + a.width / 2, y: a.y + a.height / 2 };
    }, [visibleArea]);

    /** Where the pointer last was over the board; null once it has left. */
    const pointerRef = useRef<Point | null>(null);

    // --- Gestures and actions ---

    const gestures = useGestures({
        board, viewportRef, panBy, toBoard, visibleArea, tool, style, selectedIds, setSelectedIds, snapping, onDrawn: placed,
    });

    const actions = useActions({
        board, selectedIds, setSelectedIds,
        pastePoint: () => (pointerRef.current ? toBoard(pointerRef.current) : middle()),
        onStyleChange: (patch) => setStyle(prev => {
            const next = { ...prev, ...patch };
            saveStyle(next);
            return next;
        }),
    });

    const fitToContent = useCallback(() => {
        const b = boundsOfAll(sceneRef.current.values());
        if (b) fit(b);
        else setViewport({ x: 0, y: 0, zoom: 1 });
    }, [fit, sceneRef, setViewport]);

    // First visit to a board: bring what is on it into view
    const placedView = useRef(wasSaved);
    useEffect(() => {
        if (!isReady || placedView.current || scene.size === 0) return;
        const b = boundsOfAll(scene.values());
        if (!b) return;
        placedView.current = true;
        fit(b, { maxZoom: 1 });
    }, [isReady, scene, fit]);

    // Panned to where nothing is, with things elsewhere
    const isLost = useMemo(() => {
        if (scene.size === 0 || !containerRef.current) return false;
        const r = containerRef.current.getBoundingClientRect();
        const a = { x: -viewport.x / viewport.zoom, y: -viewport.y / viewport.zoom, w: r.width / viewport.zoom, h: r.height / viewport.zoom };
        for (const o of scene.values()) {
            const b = boundsOf(o);
            if (b && b.x < a.x + a.w && b.x + b.width > a.x && b.y < a.y + a.h && b.y + b.height > a.y) return false;
        }
        return true;
    }, [scene, viewport]);

    // --- Text ---

    /** Opens the inline editor; false if the object takes no text. */
    const startTextEdit = (id: string): boolean => {
        if (!canHoldText(sceneRef.current.get(id))) return false;
        setSelectedIds([id]);
        setEditing({ id, draft: null });
        return true;
    };

    const startNewText = (at: Point) => {
        const draft = newText(at, style, topZ(sceneRef.current));
        setSelectedIds(NO_IDS);
        setEditing({ id: draft.id, draft });
    };

    const editedObject = editing ? editing.draft ?? scene.get(editing.id) : undefined;

    const commitText = (text: string) => {
        if (!editing) return;
        const o = editing.draft ?? sceneRef.current.get(editing.id);
        setEditing(null);
        if (!canHoldText(o)) return;
        const isEmpty = !text.trim();
        if (o.type === 'whiteboard_text' && isEmpty) {
            // An empty text object is just noise: drop it
            if (!editing.draft) board.commit({ remove: [o.id] });
            return;
        }
        if (editing.draft || (o.data.text ?? '') !== text) board.commitMoved([withData(o as SceneObject, { text: isEmpty ? '' : text } as Partial<SceneObject['data']>)]);
        if (editing.draft) setSelectedIds([o.id]);
    };

    const editAt = (client: Point) => {
        const p = toBoard(client);
        const hit = hitTest(p, sceneRef.current, 5 / viewportRef.current.zoom);
        if (!hit) startNewText(p);
        // Reaches a single object inside a group
        else if (!startTextEdit(hit.id)) setSelectedIds([hit.id]);
    };

    // --- Images ---

    const addImages = useCallback(async (files: File[], at: Point) => {
        if (!workspaceId) return;
        await Promise.all(files.map(async (file, i) => {
            try {
                const res = await uploadFile(workspaceId, file);
                const src = `/api/v1/workspaces/${workspaceId}/files/${res.filename}`;
                let width = res.width ?? 0;
                let height = res.height ?? 0;
                if (!width || !height) {
                    const img = new Image();
                    img.src = src;
                    await img.decode().catch(() => undefined);
                    width = img.naturalWidth || 400;
                    height = img.naturalHeight || 300;
                }
                // Fit within 400 units, like a freshly dropped picture
                const scale = Math.min(1, 400 / Math.max(width, height));
                width *= scale;
                height *= scale;
                const o: ImageObject = {
                    id: generateId(),
                    type: 'image',
                    data: {
                        z: topZ(sceneRef.current),
                        position: { x: at.x - width / 2 + i * 24, y: at.y - height / 2 + i * 24 },
                        dimensions: { width, height },
                        src,
                        name: res.original_name,
                    },
                };
                board.commit({ set: [o] });
                setTool('select');
                setSelectedIds([o.id]);
            } catch {
                addToast({ title: t('whiteboard.imageUploadFailed'), type: 'error' });
            }
        }));
    }, [workspaceId, board, sceneRef, addToast, t]);

    const imagesOf = (data: DataTransfer | null) => [...(data?.files ?? [])].filter(f => f.type.startsWith('image/'));

    const pasteText = (text: string) => {
        if (actions.paste(text)) return;
        const plain = text.replace(/\r\n?/g, '\n').trim().slice(0, 5000);
        if (!plain) return;
        const o = newText(pointerRef.current ? toBoard(pointerRef.current) : middle(), style, topZ(sceneRef.current), plain);
        board.commit({ set: [o] });
        setTool('select');
        setSelectedIds([o.id]);
    };

    /** Paste picked from the menu: there is no paste event to read from. */
    const pasteFromMenu = async () => {
        const text = await navigator.clipboard?.readText?.().catch(() => null) ?? null;
        if (text) pasteText(text);
        else actions.paste();
    };

    // --- Export ---

    const exportAs = async (as: 'png' | 'svg' | 'clipboard', ids: string[] | null = null) => {
        const picked = ids && new Set(ids);
        const objects = sortScene(sceneRef.current).filter(o => !picked || picked.has(o.id));
        const noteText = (id: string) =>
            (containerRef.current?.querySelector(`[data-object-id="${CSS.escape(id)}"]`) as HTMLElement | null)?.innerText ?? '';
        const render = async () => {
            const drawing = await sceneToSvg(objects, noteText);
            if (!drawing) throw new Error('nothing to export');
            return drawing;
        };
        const name = view?.name?.trim() || t('whiteboard.fileName');
        try {
            if (as === 'svg') download(new Blob([(await render()).svg], { type: 'image/svg+xml' }), `${name}.svg`);
            else if (as === 'png') download(await svgToPng(await render()), `${name}.png`);
            else {
                // Safari only allows this when the item is created within the click, with the picture to follow
                await navigator.clipboard.write([new ClipboardItem({ 'image/png': render().then(svgToPng) })]);
                addToast({ title: t('whiteboard.copiedAsPng'), type: 'success' });
            }
        } catch {
            addToast({ title: t('whiteboard.exportFailed'), type: 'error' });
        }
    };

    const clearAll = () => {
        if (!window.confirm(t('whiteboard.clearConfirm'))) return;
        board.commit({ remove: [...sceneRef.current.keys()] });
    };

    const handleElementAdded = useCallback((element: { id: string; type: string; name?: string; data: unknown }) => {
        const o = parseSceneObject({ id: element.id, type: element.type, name: element.name, data: element.data });
        if (!o) return;
        board.commit({ set: [withData(o, { z: topZ(sceneRef.current) })] });
        setTool('select');
        setSelectedIds([o.id]);
    }, [board, sceneRef]);

    // --- Pointer input ---

    // Mobile browsers only open the keyboard when an editor is focused inside a
    // tap (touchend), so text editing starts there; and the emulated mouse events
    // that follow a tap must not run the handlers again.
    const lastTouchAtRef = useRef(0);
    const touchStartRef = useRef<{ x: number; y: number; time: number } | null>(null);
    const lastTapRef = useRef<{ x: number; y: number; time: number } | null>(null);
    const pinchRef = useRef<{ distance: number; middle: Point } | null>(null);
    // Mouse button that started the gesture in progress, if any
    const mouseButtonRef = useRef<number | null>(null);

    const press = (info: PointerInfo) => {
        if (isSpacePressed || !canEdit || tool === 'hand') {
            gestures.startPan(info.client);
            return;
        }
        const p = toBoard(info.client);
        if (tool === 'note') {
            setPlaceAt(p);
            setIsAddingNote(true);
        } else if (tool === 'map' || tool === 'calendar') {
            setPlaceAt(p);
            setAddingViewType(tool);
        } else if (tool === 'image') {
            setPlaceAt(p);
            imageInputRef.current?.click();
        } else if (tool !== 'text') gestures.begin(info);
    };

    const mouseInfo = (e: React.MouseEvent | MouseEvent): PointerInfo => ({
        client: { x: e.clientX, y: e.clientY }, shift: e.shiftKey, alt: e.altKey, ctrl: e.ctrlKey || e.metaKey, touch: false,
    });

    const touchInfo = (touch: { clientX: number; clientY: number }): PointerInfo => ({
        client: { x: touch.clientX, y: touch.clientY }, shift: false, alt: false, ctrl: false, touch: true,
    });

    /** True for the mouse events a browser emulates right after a touch (already handled as touch). */
    const isEmulatedMouse = (e: React.MouseEvent) => {
        if (Date.now() - lastTouchAtRef.current > 800) return false;
        // Also keeps the emulated mousedown from moving focus out of an open editor
        e.preventDefault();
        return true;
    };

    // A mouse gesture starts on the canvas but is followed on the window, so it still
    // ends when the button is released over a panel or outside the whiteboard.
    const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
        if (isEmulatedMouse(e)) return;
        // Left and middle only: the context menu swallows the right button's mouseup
        if (e.button > 1 || (e.button === 0 && e.ctrlKey && /Mac/.test(navigator.platform))) return;
        if (mouseButtonRef.current !== null && mouseButtonRef.current !== e.button) return;
        const info = mouseInfo(e);
        if (tool === 'text' && e.button === 0 && canEdit && !isSpacePressed) {
            // Keep the click from stealing focus from the editor that opens below
            e.preventDefault();
            if (editing) (document.activeElement as HTMLElement | null)?.blur();
            startNewText(toBoard(info.client));
            if (!keepTool) setTool('select');
            return;
        }
        mouseButtonRef.current = e.button;
        if (e.button === 1) {
            e.preventDefault();
            gestures.startPan(info.client);
        } else press(info);
    };

    const handleDoubleClick = (e: React.MouseEvent<HTMLDivElement>) => {
        if (!canEdit || tool !== 'select' || isSpacePressed || isEmulatedMouse(e)) return;
        editAt({ x: e.clientX, y: e.clientY });
    };

    const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
        lastTouchAtRef.current = Date.now();
        if (e.touches.length > 1) {
            // A second finger turns the gesture into a pinch: undo what the first one began
            gestures.cancel();
            touchStartRef.current = null;
            pinchRef.current = pinchOf(e.touches);
            return;
        }
        const touch = e.touches[0];
        pointerRef.current = { x: touch.clientX, y: touch.clientY };
        touchStartRef.current = { x: touch.clientX, y: touch.clientY, time: Date.now() };
        // Tapping the canvas ends an open edit (the emulated mousedown that would
        // normally blur it is suppressed)
        if (editing) (document.activeElement as HTMLElement | null)?.blur();
        press(touchInfo(touch));
    };

    const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
        if (e.touches.length > 1) {
            const before = pinchRef.current;
            const now = pinchOf(e.touches);
            pinchRef.current = now;
            if (!before) return;
            const r = containerRef.current!.getBoundingClientRect();
            panBy(now.middle.x - before.middle.x, now.middle.y - before.middle.y);
            zoomBy(now.distance / Math.max(1, before.distance), { x: now.middle.x - r.left, y: now.middle.y - r.top });
            return;
        }
        // The finger left after a pinch does nothing until it is lifted
        if (pinchRef.current) return;
        const info = touchInfo(e.touches[0]);
        gestures.step(info);
        sendCursor(toBoard(info.client));
    };

    const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
        lastTouchAtRef.current = Date.now();
        if (e.touches.length > 0) return;
        const wasPinch = !!pinchRef.current;
        pinchRef.current = null;
        gestures.end();
        sendCursor(null);

        const touch = e.changedTouches[0];
        const start = touchStartRef.current;
        touchStartRef.current = null;
        const isTap = !wasPinch && !!touch && !!start && Date.now() - start.time < 500 &&
            Math.hypot(touch.clientX - start.x, touch.clientY - start.y) < 10;
        if (!isTap || !canEdit) {
            lastTapRef.current = null;
            return;
        }
        const client = { x: touch.clientX, y: touch.clientY };

        // Text tool: create the text and focus its editor within this tap
        if (tool === 'text') {
            e.preventDefault();
            flushSync(() => {
                startNewText(toBoard(client));
                if (!keepTool) setTool('select');
            });
            return;
        }

        // Double-tap = double-click
        const now = Date.now();
        const prev = lastTapRef.current;
        if (prev && now - prev.time < 350 && Math.hypot(client.x - prev.x, client.y - prev.y) < 25) {
            lastTapRef.current = null;
            if (tool === 'select') {
                e.preventDefault();
                flushSync(() => editAt(client));
            }
        } else {
            lastTapRef.current = { ...client, time: now };
        }
    };

    // The system took the touch over (notification, app switch): drop the gesture
    const handleTouchCancel = () => {
        touchStartRef.current = null;
        lastTapRef.current = null;
        pinchRef.current = null;
        gestures.cancel();
    };

    const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
        const files = imagesOf(e.dataTransfer);
        if (files.length === 0) return;
        e.preventDefault();
        if (canEdit) addImages(files, toBoard({ x: e.clientX, y: e.clientY }));
    };

    /** The menu acts on what was right-clicked, or on the selection it is part of. */
    const handleMenuOpen = (open: boolean) => {
        if (!open) return;
        gestures.cancel();
        mouseButtonRef.current = null;
        if (!pointerRef.current) return;
        const hit = hitTest(toBoard(pointerRef.current), sceneRef.current, 8 / viewportRef.current.zoom, { locked: true });
        if (!hit) setSelectedIds(NO_IDS);
        else if (!selectedIds.includes(hit.id)) setSelectedIds(expandToGroups([hit.id], sceneRef.current));
    };

    // Boards inside a note take keys and the wheel only after being clicked
    const isFocusedRef = useRef(!isReadOnly);
    useEffect(() => {
        if (!isReadOnly) return;
        const onDown = (e: PointerEvent) => {
            isFocusedRef.current = !!containerRef.current?.contains(e.target as Node);
        };
        window.addEventListener('pointerdown', onDown, true);
        return () => window.removeEventListener('pointerdown', onDown, true);
    }, [isReadOnly]);

    // Not a React handler: those can't keep the page from scrolling or zooming
    useEffect(() => {
        if (!surface) return;
        const onWheel = (e: WheelEvent) => {
            const zooming = e.ctrlKey || e.metaKey;
            if (!zooming && !isFocusedRef.current) return;
            e.preventDefault();
            const unit = e.deltaMode === 1 ? 24 : e.deltaMode === 2 ? 400 : 1;
            let dx = e.deltaX * unit;
            let dy = e.deltaY * unit;
            if (zooming) {
                const r = surface.getBoundingClientRect();
                // A mouse wheel sends about 100 a notch, a pinch on a trackpad just a few at a time
                zoomBy(Math.exp(-Math.max(-20, Math.min(20, dy)) * 0.01), { x: e.clientX - r.left, y: e.clientY - r.top });
                return;
            }
            if (e.shiftKey && dx === 0) [dx, dy] = [dy, 0];
            panBy(-dx, -dy);
        };
        surface.addEventListener('wheel', onWheel, { passive: false });
        return () => surface.removeEventListener('wheel', onWheel);
    }, [surface, zoomBy, panBy]);

    const handleMouseMove = (e: MouseEvent) => {
        const info = mouseInfo(e);
        const isOver = e.target === surface;
        if (isOver) pointerRef.current = info.client;
        if (mouseButtonRef.current === null) {
            if (!canEdit) return;
            if (isOver) {
                gestures.hover(info);
                sendCursor(toBoard(info.client));
            }
            return;
        }
        // The mouseup was missed (e.g. released over an iframe or a native menu)
        const heldMask = mouseButtonRef.current === 1 ? 4 : 1;
        if (!(e.buttons & heldMask)) {
            mouseButtonRef.current = null;
            gestures.end();
            return;
        }
        gestures.step(info);
        if (canEdit) sendCursor(toBoard(info.client));
    };

    const handleMouseUp = (e: MouseEvent) => {
        if (mouseButtonRef.current !== e.button) return;
        mouseButtonRef.current = null;
        gestures.end();
    };

    // --- Keyboard and clipboard ---

    const handleKeyDown = (e: KeyboardEvent) => {
        if (!isFocusedRef.current || isElsewhere(e.target) || e.isComposing) return;
        const ctrl = e.ctrlKey || e.metaKey;
        const key = e.key.toLowerCase();
        const run = (action: () => void) => {
            e.preventDefault();
            action();
        };

        // Looking around: always available
        if (key === 'escape') {
            if (gestures.isActive()) gestures.cancel();
            else if (tool !== 'select') setTool('select');
            else setSelectedIds(NO_IDS);
            return;
        }
        if (key === '?') return setShowShortcuts(v => !v);
        if (key === ' ') {
            // On a button reached with the keyboard, Space presses it
            if (e.target instanceof HTMLElement && e.target.matches('button:focus-visible')) return;
            return run(() => setIsSpacePressed(true));
        }
        if (ctrl && (key === '=' || key === '+')) return run(() => zoomBy(1.2));
        if (ctrl && key === '-') return run(() => zoomBy(1 / 1.2));
        if (ctrl && key === '0') return run(resetZoom);
        if (e.shiftKey && !ctrl && e.code === 'Digit1') return run(fitToContent);
        if (e.shiftKey && !ctrl && e.code === 'Digit2') {
            const b = boundsOfAll(selectedObjects);
            return run(() => { if (b) fit(b); });
        }

        // An edit in the middle of a drag would fight with it
        if (!canEdit || gestures.isActive()) return;

        if (ctrl && e.altKey) {
            if (e.code === 'KeyC') run(actions.copyStyle);
            else if (e.code === 'KeyV') run(actions.pasteStyle);
            return;
        }
        if (ctrl) {
            if (key === 'z') return run(e.shiftKey ? redo : undo);
            if (key === 'y') return run(redo);
            if (key === 'a') return run(() => { setTool('select'); actions.selectAll(); });
            if (key === 'd') return run(actions.duplicate);
            if (key === 'g') return run(e.shiftKey ? actions.ungroup : actions.group);
            if (key === 'l' && e.shiftKey) return run(actions.toggleLock);
            if (e.code === 'BracketRight') return run(() => actions.order(e.shiftKey ? 'front' : 'forward'));
            if (e.code === 'BracketLeft') return run(() => actions.order(e.shiftKey ? 'back' : 'backward'));
            return;
        }
        if (e.altKey) return;
        if (selectedIds.length > 0) {
            if (key === 'delete' || key === 'backspace') return run(actions.remove);
            const step = e.shiftKey ? 10 : 1;
            if (key === 'arrowleft') return run(() => actions.nudge(-step, 0));
            if (key === 'arrowright') return run(() => actions.nudge(step, 0));
            if (key === 'arrowup') return run(() => actions.nudge(0, -step));
            if (key === 'arrowdown') return run(() => actions.nudge(0, step));
            if (key === 'enter' && selectedIds.length === 1 && !(e.target instanceof HTMLElement && e.target.closest('button'))) {
                if (startTextEdit(selectedIds[0])) e.preventDefault();
                return;
            }
        }
        if (e.shiftKey) return;
        if (key === 'q') return setKeepTool(v => !v);
        const picked = (Object.keys(TOOL_SHORTCUTS) as Tool[]).find(k => TOOL_SHORTCUTS[k]!.toLowerCase() === key || TOOL_NUMBERS[k] === key);
        if (picked) pickTool(picked);
    };

    const handleKeyUp = (e: KeyboardEvent) => {
        if (e.key !== ' ') return;
        setIsSpacePressed(false);
        if (gestures.active === 'pan') gestures.end();
    };

    const handleClipboard = (e: ClipboardEvent) => {
        if (!canEdit || !isFocusedRef.current || isElsewhere(e.target) || !e.clipboardData) return;
        if (e.type === 'paste') {
            e.preventDefault();
            const images = imagesOf(e.clipboardData);
            if (images.length > 0) addImages(images, pointerRef.current ? toBoard(pointerRef.current) : middle());
            else pasteText(e.clipboardData.getData('text/plain'));
            return;
        }
        // Text marked somewhere on the page is what the person means to copy
        if (window.getSelection()?.toString()) return;
        const text = e.type === 'cut' ? actions.cut() : actions.copy();
        if (!text) return;
        e.preventDefault();
        e.clipboardData.setData('text/plain', text);
    };

    // One set of listeners for the life of the board, always running the latest handlers
    const windowHandlers = { handleMouseMove, handleMouseUp, handleKeyDown, handleKeyUp, handleClipboard };
    const windowHandlersRef = useRef(windowHandlers);
    useLayoutEffect(() => {
        windowHandlersRef.current = windowHandlers;
    });
    useEffect(() => {
        const h = windowHandlersRef;
        const onMove = (e: MouseEvent) => h.current.handleMouseMove(e);
        const onUp = (e: MouseEvent) => h.current.handleMouseUp(e);
        const onKeyDown = (e: KeyboardEvent) => h.current.handleKeyDown(e);
        const onKeyUp = (e: KeyboardEvent) => h.current.handleKeyUp(e);
        const onClipboard = (e: ClipboardEvent) => h.current.handleClipboard(e);
        const onBlur = () => setIsSpacePressed(false);
        window.addEventListener('mousemove', onMove, true);
        window.addEventListener('mouseup', onUp, true);
        window.addEventListener('keydown', onKeyDown);
        window.addEventListener('keyup', onKeyUp);
        window.addEventListener('blur', onBlur);
        document.addEventListener('copy', onClipboard);
        document.addEventListener('cut', onClipboard);
        document.addEventListener('paste', onClipboard);
        return () => {
            window.removeEventListener('mousemove', onMove, true);
            window.removeEventListener('mouseup', onUp, true);
            window.removeEventListener('keydown', onKeyDown);
            window.removeEventListener('keyup', onKeyUp);
            window.removeEventListener('blur', onBlur);
            document.removeEventListener('copy', onClipboard);
            document.removeEventListener('cut', onClipboard);
            document.removeEventListener('paste', onClipboard);
        };
    }, []);

    // --- What to show ---

    const hasLocked = selectedObjects.some(o => o.data.locked);
    const canUngroup = selectedIds.some(id => !!getGroupId(id, scene));
    const canGroup = selectedIds.length >= 2 && selectedGroupId(selectedIds, scene) === null;

    const panel = useMemo((): { style: Partial<Style>; selection: SelectionInfo | null } | null => {
        if (!canEdit || hasLocked) return null;
        if (selectedObjects.length === 0) {
            const keys = toolKeys(tool);
            return keys.length > 0 ? { style: Object.fromEntries(keys.map(k => [k, style[k]])), selection: null } : null;
        }
        const shape = selectedObjects.map(o => (o.type === 'shape' && o.data.type !== 'line' ? o.data.type : null)).find(Boolean) ?? null;
        return {
            style: readStyle(selectedObjects),
            selection: {
                count: selectedObjects.length,
                units: countUnits(selectedIds, scene),
                canGroup,
                canUngroup,
                shape: shape === 'circle' ? 'ellipse' : shape,
            },
        };
    }, [canEdit, hasLocked, selectedObjects, selectedIds, scene, tool, style, canGroup, canUngroup]);

    // The single-column style panel closes once there is nothing left to style
    const hasPanel = !!panel;
    useEffect(() => {
        if (!hasPanel) setIsPropsOpen(false);
    }, [hasPanel]);

    const handles = useMemo(() => (
        canEdit && tool === 'select' && !hasLocked && !editing && (gestures.active === null || gestures.active === 'end')
            ? selectionHandles(selectedIds, scene, viewport.zoom)
            : null
    ), [canEdit, tool, hasLocked, editing, gestures.active, selectedIds, scene, viewport.zoom]);

    const cursor = (() => {
        if (gestures.active === 'pan') return 'grabbing';
        if (isSpacePressed || !canEdit || tool === 'hand') return 'grab';
        if (gestures.active === 'move') return 'move';
        if (gestures.active === 'rotate' || gestures.active === 'end') return 'grabbing';
        if (tool === 'select') return gestures.hoverCursor ?? 'default';
        if (tool === 'text') return 'text';
        return tool === 'image' ? 'copy' : isObjectTool(tool) ? 'default' : 'crosshair';
    })();

    if (!isReady) {
        return (
            <div className={`relative flex h-full w-full items-center justify-center ${CANVAS_BG}`}>
                <div className="flex flex-col items-center gap-3">
                    <div className="h-8 w-8 animate-spin rounded-full border-2 border-neutral-300 border-t-primary" />
                    <span className="text-sm text-muted-foreground">{t('whiteboard.loading')}</span>
                </div>
            </div>
        );
    }

    const only = selectedObjects.length === 1 ? selectedObjects[0] : null;
    const toolbar = (
        <WhiteboardToolbar
            compact={isCompact}
            currentTool={tool}
            setCurrentTool={pickTool}
            shapeTool={lastShapeTool}
            objectTool={lastObjectTool}
            isLocked={!canEdit}
            keepTool={keepTool}
            onToggleKeepTool={() => setKeepTool(v => !v)}
        />
    );
    const hint = canEdit && (
        <SelectionHint
            compact={isCompact}
            count={selectedIds.length}
            canGroup={canGroup}
            canUngroup={canUngroup}
            onGroup={actions.group}
            onUngroup={actions.ungroup}
        />
    );

    return (
        <>
            <div ref={containerRef} className={`relative isolate h-full w-full select-none overflow-hidden ${CANVAS_BG}`}>
                <BackgroundLayer viewport={viewport} />

                <SceneLayer
                    scene={scene}
                    viewport={viewport}
                    workspaceId={workspaceId}
                    onNoteHeightChange={setNoteHeight}
                    editingId={editing?.id ?? null}
                    erasingIds={gestures.erasingIds}
                />

                <OverlayLayer
                    scene={scene}
                    viewport={viewport}
                    selectedIds={editing && only && isLinear(only) ? NO_IDS : selectedIds}
                    handles={handles}
                    marquee={gestures.marquee}
                    guides={gestures.guides}
                    attach={gestures.attach}
                    peers={peers}
                />

                <PeerCursors peers={peers} viewport={viewport} />

                {/* Transparent layer that takes all pointer input */}
                <WhiteboardContextMenu
                    disabled={!canEdit || tool !== 'select'}
                    onOpenChange={handleMenuOpen}
                    selection={selectedIds.length === 0 ? null : {
                        count: selectedIds.length, locked: hasLocked, canGroup, canUngroup, canEditText: canHoldText(only),
                    }}
                    actions={actions}
                    onPaste={pasteFromMenu}
                    onEditText={() => { if (only) setTimeout(() => startTextEdit(only.id)); }}
                    onCopyPng={() => exportAs('clipboard', selectedIds)}
                    onFit={fitToContent}
                >
                    <div
                        ref={setSurface}
                        data-testid="whiteboard-surface"
                        className="absolute inset-0"
                        style={{ zIndex: 40, cursor, touchAction: 'none' }}
                        onMouseDown={handleMouseDown}
                        onMouseLeave={() => {
                            pointerRef.current = null;
                            gestures.clearHover();
                            sendCursor(null);
                        }}
                        onContextMenu={(e) => {
                            pointerRef.current = { x: e.clientX, y: e.clientY };
                            if (!canEdit || tool !== 'select') e.preventDefault();
                        }}
                        onTouchStart={handleTouchStart}
                        onTouchMove={handleTouchMove}
                        onTouchEnd={handleTouchEnd}
                        onTouchCancel={handleTouchCancel}
                        onDoubleClick={handleDoubleClick}
                        onDragOver={(e) => { if (canEdit && e.dataTransfer.types.includes('Files')) e.preventDefault(); }}
                        onDrop={handleDrop}
                    />
                </WhiteboardContextMenu>

                {editing && canHoldText(editedObject) && !isReadOnly && (
                    <InlineTextEditor key={editing.id} object={editedObject} viewport={viewport} onCommit={commitText} />
                )}

                {/* Sync status — quiet dot when connected, explicit badge when not */}
                {!isReadOnly && (
                    <Tooltip text={isConnected ? t('whiteboard.connected') : t('whiteboard.disconnected')} side="left">
                        <div
                            className={`absolute right-3 top-3 z-50 flex h-9 items-center gap-2 px-3 ${ISLAND} ${isConnected ? '' : '!bg-red-50 dark:!bg-red-950/80'}`}
                            role="status"
                        >
                            <span className="relative flex h-2 w-2">
                                {!isConnected && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-400 opacity-75" />}
                                <span className={`relative inline-flex h-2 w-2 rounded-full ${isConnected ? 'bg-green-500' : 'bg-red-500'}`} />
                            </span>
                            {!isConnected && (
                                <span className="text-xs font-medium text-red-600 dark:text-red-400">{t('whiteboard.disconnected')}</span>
                            )}
                        </div>
                    </Tooltip>
                )}

                {!isReadOnly && (
                    <WhiteboardMenu
                        canEdit={canEdit}
                        isEmpty={scene.size === 0}
                        snapping={snapping}
                        onToggleSnapping={() => {
                            localStorage.setItem(SNAP_KEY, snapping ? 'off' : 'on');
                            setSnapping(!snapping);
                        }}
                        onFit={fitToContent}
                        onExport={(as) => exportAs(as)}
                        onShortcuts={() => setShowShortcuts(true)}
                        onClear={clearAll}
                    />
                )}

                {/* Undo / redo, zoom and lock (bottom-centre; top-centre in the single-column layout) */}
                <WhiteboardControls
                    zoom={viewport.zoom}
                    readOnly={isReadOnly}
                    isLocked={isLocked}
                    canUndo={canUndo && isConnected}
                    canRedo={canRedo && isConnected}
                    onUndo={undo}
                    onRedo={redo}
                    onZoomIn={() => zoomBy(1.2)}
                    onZoomOut={() => zoomBy(1 / 1.2)}
                    onResetZoom={resetZoom}
                    onFit={fitToContent}
                    onToggleLock={() => {
                        setIsLocked(v => !v);
                        setSelectedIds(NO_IDS);
                    }}
                    compact={isCompact}
                />

                {isLost && (
                    <button
                        type="button"
                        onClick={fitToContent}
                        className={`absolute left-1/2 z-50 -translate-x-1/2 px-3 py-1.5 text-xs text-neutral-700 hover:bg-neutral-50 dark:text-neutral-200 dark:hover:bg-neutral-700 ${ISLAND} ${isCompact ? 'top-14' : 'bottom-16'}`}
                    >
                        {t('whiteboard.backToContent')}
                    </button>
                )}

                {!isReadOnly && (isCompact ? (
                    /* Single-column: everything docked along the bottom edge */
                    <div className="pointer-events-none absolute inset-x-3 bottom-3 z-50 flex flex-col items-center gap-2 [&>*]:pointer-events-auto">
                        {isPropsOpen && panel && (
                            <WhiteboardToolProperties {...panel} onChange={actions.setStyle} actions={actions} className="w-full max-w-md max-h-[40vh]" />
                        )}
                        {panel && (
                            <div className="!pointer-events-none flex w-full items-center justify-end gap-2 [&>*]:pointer-events-auto">
                                {hint}
                                <button
                                    type="button"
                                    onClick={() => setIsPropsOpen(v => !v)}
                                    aria-label={t('whiteboard.style')}
                                    aria-pressed={isPropsOpen}
                                    className={`${ISLAND} ${ISLAND_BTN} shrink-0 ${isPropsOpen ? ISLAND_BTN_ACTIVE : ''}`}
                                >
                                    <SlidersHorizontal size={17} strokeWidth={1.75} />
                                </button>
                            </div>
                        )}
                        {toolbar}
                    </div>
                ) : (
                    <>
                        {toolbar}
                        {panel && <WhiteboardToolProperties {...panel} onChange={actions.setStyle} actions={actions} />}
                        {hint}
                    </>
                ))}

                {/* Empty state */}
                {scene.size === 0 && !editing && (
                    <div className="pointer-events-none absolute inset-0 flex items-center justify-center px-6" style={{ zIndex: 35 }}>
                        <div className="flex flex-col items-center gap-3 text-center">
                            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-neutral-200/60 text-neutral-500 dark:bg-neutral-800 dark:text-neutral-400">
                                <PenLine size={22} />
                            </div>
                            <div className="text-sm font-medium text-neutral-600 dark:text-neutral-300">{t('whiteboard.emptyState')}</div>
                            {!isReadOnly && <div className="max-w-xs text-xs text-muted-foreground">{t('whiteboard.emptyStateHint')}</div>}
                        </div>
                    </div>
                )}
            </div>

            <WhiteboardShortcutsDialog open={showShortcuts} onOpenChange={setShowShortcuts} />

            {!isReadOnly && workspaceId && viewId && (
                <>
                    <AddElementDialog
                        workspaceId={workspaceId}
                        viewId={viewId}
                        isOpen={isAddingNote}
                        onOpenChange={(open) => {
                            setIsAddingNote(open);
                            // Closing the picker (added or cancelled) ends the note tool
                            if (!open) setTool('select');
                        }}
                        onElementAdded={handleElementAdded}
                        position={placeAt}
                    />
                    <AddViewDialog
                        workspaceId={workspaceId}
                        viewId={viewId}
                        viewType={addingViewType}
                        position={placeAt}
                        onOpenChange={(open) => {
                            if (open) return;
                            setAddingViewType(null);
                            setTool('select');
                        }}
                        onElementAdded={handleElementAdded}
                    />
                    <input
                        ref={imageInputRef}
                        type="file"
                        accept="image/*"
                        multiple
                        className="hidden"
                        onChange={(e) => {
                            const files = [...(e.target.files ?? [])];
                            e.target.value = '';
                            addImages(files, placeAt);
                        }}
                    />
                </>
            )}
        </>
    );
};

const pinchOf = (touches: React.TouchList) => {
    const [a, b] = [touches[0], touches[1]];
    return {
        distance: Math.hypot(b.clientX - a.clientX, b.clientY - a.clientY),
        middle: { x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2 },
    };
};

export default WhiteboardViewComponent;
