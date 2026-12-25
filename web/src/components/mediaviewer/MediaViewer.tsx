import { KeyboardEvent as ReactKeyboardEvent, MouseEvent, PointerEvent, SyntheticEvent, useCallback, useEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { ChevronLeft, ChevronRight, X } from "lucide-react"
import { useTranslation } from "react-i18next"
import { twMerge } from "tailwind-merge"
import { knownDimensions } from "@/lib/image"
import { ViewerItem } from "./context"
import { AudioSlide, ImageSlide, VideoSlide } from "./slides"

/** Offset from the centered position, and scale relative to the fitted size. */
interface Zoom { scale: number; x: number; y: number }
interface Point { x: number; y: number }

type Gesture =
    | { mode: "pending" | "slide" | "dismiss"; start: Point; time: number }
    | { mode: "pan"; start: Point; zoom: Zoom }
    | { mode: "pinch"; mid: Point; distance: number; zoom: Zoom }

const NO_ZOOM: Zoom = { scale: 1, x: 0, y: 0 }
const FADE_MS = 200
const SLIDE_GAP = 24
/** Movement in px before a press counts as a drag. */
const DRAG_THRESHOLD = 8
const DOUBLE_TAP_MS = 300
/** Height of the native video controls, where a drag seeks instead of paging. */
const VIDEO_CONTROLS_HEIGHT = 72

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))
const midpoint = (a: Point, b: Point) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
const stopPropagation = (e: SyntheticEvent) => e.stopPropagation()

const onMediaControls = (e: PointerEvent) => {
    const media = (e.target as HTMLElement).closest("video, audio")
    if (!media) return false
    return media.tagName === "AUDIO" || e.clientY > media.getBoundingClientRect().bottom - VIDEO_CONTROLS_HEIGHT
}

interface MediaViewerProps {
    items: ViewerItem[]
    startIndex: number
    onClose: () => void
}

/**
 * Full-screen carousel over images, videos and audio. Swipe, arrow keys or the
 * side buttons page through; images zoom with the wheel, a pinch or a double
 * tap; dragging up or down, Escape and the backdrop close it.
 */
const MediaViewer = ({ items, startIndex, onClose }: MediaViewerProps) => {
    const { t } = useTranslation()
    const count = items.length
    // With fewer than three items the same one would be both neighbours.
    const loop = count >= 3
    // Unbounded when looping, so paging past the end keeps sliding the same way.
    const [position, setPosition] = useState(startIndex)
    const indexOf = (pos: number) => ((pos % count) + count) % count
    const index = indexOf(position)
    const current = items[index]
    const hasPrevious = loop || position > 0
    const hasNext = loop || position < count - 1

    const [visible, setVisible] = useState(false)
    const [paged, setPaged] = useState(false)
    const [drag, setDrag] = useState<Point>({ x: 0, y: 0 })
    const [zoom, setZoomState] = useState(NO_ZOOM)
    // Off while a finger or the wheel drives the movement.
    const [animate, setAnimate] = useState(true)

    const rootRef = useRef<HTMLDivElement>(null)
    const imageRef = useRef<HTMLDivElement>(null)
    const zoomRef = useRef(NO_ZOOM)
    const pointers = useRef(new Map<number, Point>())
    const gesture = useRef<Gesture | null>(null)
    const lastTap = useRef<{ time: number; at: Point } | null>(null)
    const suppressClick = useRef(false)
    const closeTimer = useRef<number>()

    const setZoom = useCallback((next: Zoom) => {
        zoomRef.current = next
        setZoomState(next)
    }, [])

    const close = useCallback(() => {
        if (closeTimer.current) return
        setVisible(false)
        closeTimer.current = window.setTimeout(onClose, FADE_MS)
    }, [onClose])

    const go = useCallback((step: 1 | -1) => {
        if (step === 1 ? !hasNext : !hasPrevious) return
        setAnimate(true)
        setZoom(NO_ZOOM)
        setPosition(p => p + step)
        setPaged(true)
        // Leaves the old slide's player, so the arrow keys page again.
        rootRef.current?.focus({ preventScroll: true })
    }, [hasNext, hasPrevious, setZoom])

    /** How far the image can move each way before its edge enters the screen. */
    const panLimits = (scale: number) => {
        const box = imageRef.current
        return {
            x: Math.max(0, ((box?.offsetWidth ?? 0) * scale - window.innerWidth) / 2),
            y: Math.max(0, ((box?.offsetHeight ?? 0) * scale - window.innerHeight) / 2),
        }
    }

    const withinLimits = (next: Zoom): Zoom => {
        const limits = panLimits(next.scale)
        return { scale: next.scale, x: clamp(next.x, -limits.x, limits.x), y: clamp(next.y, -limits.y, limits.y) }
    }

    /** Enough to see the original's own pixels, and at least 4x. */
    const maxScale = () => {
        const dims = knownDimensions(current.width, current.height)
        const shown = imageRef.current?.offsetWidth
        return Math.max(4, dims && shown ? dims.width / shown : 0)
    }

    /** Scales so that what was under `from` ends up under `to`. */
    const zoomAround = (base: Zoom, scale: number, from: Point, to = from): Zoom => {
        const next = clamp(scale, 1, maxScale())
        if (next === 1) return NO_ZOOM
        const ratio = next / base.scale
        const centerX = window.innerWidth / 2
        const centerY = window.innerHeight / 2
        return withinLimits({
            scale: next,
            x: to.x - centerX - (from.x - centerX - base.x) * ratio,
            y: to.y - centerY - (from.y - centerY - base.y) * ratio,
        })
    }

    useEffect(() => {
        const previousFocus = document.activeElement
        rootRef.current?.focus({ preventScroll: true })
        const frame = requestAnimationFrame(() => setVisible(true))
        return () => {
            cancelAnimationFrame(frame)
            clearTimeout(closeTimer.current)
            closeTimer.current = undefined
            if (previousFocus instanceof HTMLElement) previousFocus.focus({ preventScroll: true })
        }
    }, [])

    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            // A video in full screen handles its own keys, Escape included.
            if (document.fullscreenElement) return
            if (e.key === "Escape") {
                close()
            } else if (e.target instanceof HTMLMediaElement) {
                // The focused player seeks and changes volume with the arrows.
                return
            } else if (e.key === "ArrowLeft") {
                go(-1)
            } else if (e.key === "ArrowRight") {
                go(1)
            } else if (e.key === " " && !(e.target instanceof HTMLButtonElement)) {
                const media = rootRef.current?.querySelector<HTMLMediaElement>("[data-active] :is(video, audio)")
                if (media?.paused) media.play().catch(() => {})
                else media?.pause()
            } else {
                return
            }
            e.preventDefault()
            // Runs before the document's listeners, so a dialog underneath
            // doesn't close as well.
            e.stopPropagation()
        }
        window.addEventListener("keydown", handleKeyDown, true)
        return () => window.removeEventListener("keydown", handleKeyDown, true)
    }, [close, go])

    // React attaches wheel listeners as passive, which can't stop the page
    // from scrolling or the browser from zooming.
    const handleWheel = (e: WheelEvent) => {
        e.preventDefault()
        if (current.type !== "image" || gesture.current) return
        const pixels = e.deltaMode === WheelEvent.DOM_DELTA_LINE ? e.deltaY * 16 : e.deltaY
        // Trackpad pinches arrive as small ctrl+wheel steps.
        const factor = Math.exp(-pixels * (e.ctrlKey ? 0.01 : 0.002))
        setAnimate(false)
        setZoom(zoomAround(zoomRef.current, zoomRef.current.scale * factor, { x: e.clientX, y: e.clientY }))
    }
    const handleWheelRef = useRef(handleWheel)
    useEffect(() => { handleWheelRef.current = handleWheel })
    useEffect(() => {
        const root = rootRef.current
        const listener = (e: WheelEvent) => handleWheelRef.current(e)
        root?.addEventListener("wheel", listener, { passive: false })
        return () => root?.removeEventListener("wheel", listener)
    }, [])

    const startPinch = () => {
        const [a, b] = [...pointers.current.values()]
        gesture.current = { mode: "pinch", mid: midpoint(a, b), distance: distance(a, b), zoom: zoomRef.current }
        suppressClick.current = true
        setDrag({ x: 0, y: 0 })
    }

    const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
        suppressClick.current = false
        if (e.button !== 0 || pointers.current.size >= 2 || onMediaControls(e)) return
        const at = { x: e.clientX, y: e.clientY }
        pointers.current.set(e.pointerId, at)
        if (pointers.current.size === 1) {
            gesture.current = { mode: "pending", start: at, time: e.timeStamp }
        } else if (current.type === "image") {
            setAnimate(false)
            startPinch()
        }
    }

    /** What a drag that has just started does, or null for nothing. */
    const dragGesture = (start: Point, time: number, dx: number, dy: number): Gesture | null => {
        const horizontal = Math.abs(dx) > Math.abs(dy)
        const zoomed = zoomRef.current
        if (zoomed.scale > 1) {
            // Dragging on past the image's edge moves to the next item.
            const limit = panLimits(zoomed.scale).x
            const atEdge = dx > 0 ? zoomed.x >= limit - 1 : zoomed.x <= 1 - limit
            if (!horizontal || !atEdge || count < 2) return { mode: "pan", start, zoom: zoomed }
        }
        if (!horizontal) return { mode: "dismiss", start, time }
        return count > 1 ? { mode: "slide", start, time } : null
    }

    const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
        if (!pointers.current.has(e.pointerId)) return
        const at = { x: e.clientX, y: e.clientY }
        pointers.current.set(e.pointerId, at)

        let active = gesture.current
        if (!active) return
        if (active.mode === "pinch") {
            const [a, b] = [...pointers.current.values()]
            const scale = active.zoom.scale * (distance(a, b) / Math.max(1, active.distance))
            setZoom(zoomAround(active.zoom, scale, active.mid, midpoint(a, b)))
            return
        }

        const dx = at.x - active.start.x
        const dy = at.y - active.start.y
        if (active.mode === "pending") {
            if (Math.hypot(dx, dy) < DRAG_THRESHOLD) return
            active = gesture.current = dragGesture(active.start, active.time, dx, dy)
            suppressClick.current = true
            if (!active) return
            // Only now: capturing on press would take the click from the video.
            e.currentTarget.setPointerCapture(e.pointerId)
            setAnimate(false)
        }
        if (active.mode === "pan") {
            setZoom(withinLimits({ ...active.zoom, x: active.zoom.x + dx, y: active.zoom.y + dy }))
        } else if (active.mode === "slide") {
            const blocked = dx > 0 ? !hasPrevious : !hasNext
            setDrag({ x: blocked ? dx * 0.3 : dx, y: 0 })
        } else {
            setDrag({ x: 0, y: dy })
        }
    }

    const handleTap = (e: PointerEvent<HTMLDivElement>) => {
        const at = { x: e.clientX, y: e.clientY }
        if (current.type !== "image" || !imageRef.current?.contains(e.target as Node)) return
        const previous = lastTap.current
        if (previous && e.timeStamp - previous.time < DOUBLE_TAP_MS && distance(previous.at, at) < 30) {
            lastTap.current = null
            setAnimate(true)
            setZoom(zoomRef.current.scale > 1 ? NO_ZOOM : zoomAround(NO_ZOOM, 2.5, at))
        } else {
            lastTap.current = { time: e.timeStamp, at }
        }
    }

    const handlePointerEnd = (e: PointerEvent<HTMLDivElement>) => {
        if (!pointers.current.delete(e.pointerId)) return
        const ended = gesture.current
        gesture.current = null
        if (!ended) return

        if (ended.mode === "pinch") {
            // The finger still down carries on by moving the image.
            const [rest] = pointers.current.values()
            if (rest && zoomRef.current.scale > 1) gesture.current = { mode: "pan", start: rest, zoom: zoomRef.current }
            return
        }
        const cancelled = e.type === "pointercancel"
        if (ended.mode === "pending") {
            if (!cancelled) handleTap(e)
            return
        }
        if (ended.mode === "pan") return

        const dx = e.clientX - ended.start.x
        const dy = e.clientY - ended.start.y
        const elapsed = Math.max(1, e.timeStamp - ended.time)
        const passed = (moved: number, far: number) =>
            !cancelled && (Math.abs(moved) > far || (Math.abs(moved) > 30 && Math.abs(moved) / elapsed > 0.4))
        setAnimate(true)
        if (ended.mode === "dismiss" && passed(dy, 120)) {
            close()
            return
        }
        setDrag({ x: 0, y: 0 })
        if (ended.mode === "slide" && passed(dx, window.innerWidth * 0.25)) go(dx > 0 ? -1 : 1)
    }

    const handleClickCapture = (e: MouseEvent) => {
        // The click that ends a drag isn't one.
        if (!suppressClick.current) return
        suppressClick.current = false
        e.preventDefault()
        e.stopPropagation()
    }

    const handleClick = (e: MouseEvent) => {
        if (!(e.target as HTMLElement).closest("[data-media]")) close()
    }

    const keepFocusInside = (e: ReactKeyboardEvent<HTMLDivElement>) => {
        e.stopPropagation()
        if (e.key !== "Tab") return
        const focusable = [...e.currentTarget.querySelectorAll<HTMLElement>("button, video, audio")].filter(el => el.tabIndex >= 0)
        const first = focusable[0]
        const last = focusable[focusable.length - 1]
        const from = document.activeElement
        if (e.shiftKey ? from === first || from === e.currentTarget : from === last) {
            e.preventDefault()
            ;(e.shiftKey ? last : first)?.focus()
        }
    }

    const renderSlide = (pos: number) => {
        const item = items[indexOf(pos)]
        const active = pos === position
        const offset = pos - position
        const playable = { item, active, autoPlay: active && !paged }
        return (
            <div
                key={pos}
                data-active={active || undefined}
                aria-hidden={!active}
                className={twMerge(
                    "absolute inset-0 flex items-center justify-center",
                    animate && "transition-transform duration-300 ease-out motion-reduce:transition-none",
                )}
                style={{ transform: `translate3d(calc(${offset * 100}% + ${offset * SLIDE_GAP + drag.x}px), ${active ? drag.y : 0}px, 0)` }}
            >
                {item.type === "video" ? <VideoSlide {...playable} />
                    : item.type === "audio" ? <AudioSlide {...playable} />
                    : (
                        <ImageSlide
                            item={item}
                            boxRef={active ? imageRef : undefined}
                            zoomed={active && zoom.scale > 1}
                            className={twMerge(
                                animate && "transition-transform duration-300 ease-out motion-reduce:transition-none",
                                active && zoom.scale > 1 && "cursor-grab active:cursor-grabbing",
                            )}
                            style={active ? { transform: `translate3d(${zoom.x}px, ${zoom.y}px, 0) scale(${zoom.scale})` } : undefined}
                        />
                    )}
            </div>
        )
    }

    const buttonClass = "absolute z-20 flex items-center justify-center rounded-full bg-black/40 text-white transition-colors hover:bg-black/70 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"

    return createPortal(
        // React events bubble through the portal to whatever holds the thumbnails.
        <div
            ref={rootRef}
            role="dialog"
            aria-modal="true"
            aria-label={current.name || t("common.mediaViewer")}
            tabIndex={-1}
            dir="ltr"
            // Keeps the note editor's undo keys off while the viewer covers it.
            data-ne-native=""
            onKeyDown={keepFocusInside}
            onClick={stopPropagation}
            onPointerDown={stopPropagation}
            onMouseDown={stopPropagation}
            onTouchStart={stopPropagation}
            className={twMerge(
                "pointer-events-auto fixed inset-0 isolate z-lightbox select-none overflow-hidden outline-none transition-opacity motion-reduce:transition-none",
                !visible && "opacity-0",
            )}
            style={{ transitionDuration: `${FADE_MS}ms` }}
        >
            <div className="absolute inset-0 bg-black" style={{ opacity: Math.max(0.4, 1 - Math.abs(drag.y) / 600) }} />
            <div
                className="absolute inset-0 z-10 touch-none"
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerEnd}
                onPointerCancel={handlePointerEnd}
                onClickCapture={handleClickCapture}
                onClick={handleClick}
            >
                {hasPrevious && renderSlide(position - 1)}
                {renderSlide(position)}
                {hasNext && renderSlide(position + 1)}
            </div>
            <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-center gap-3 bg-gradient-to-b from-black/60 to-transparent pb-6 pl-4 pr-16 pt-[calc(env(safe-area-inset-top)+1rem)] text-sm text-white">
                {count > 1 && <span className="shrink-0 tabular-nums" aria-live="polite">{index + 1} / {count}</span>}
                {current.name && <span dir="auto" className="min-w-0 truncate text-white/80">{current.name}</span>}
            </div>
            {hasPrevious && (
                <button type="button" onClick={() => go(-1)} aria-label={t("common.previous")} className={twMerge(buttonClass, "left-4 top-1/2 h-11 w-11 -translate-y-1/2 [@media(pointer:coarse)]:hidden")}>
                    <ChevronLeft size={24} />
                </button>
            )}
            {hasNext && (
                <button type="button" onClick={() => go(1)} aria-label={t("common.next")} className={twMerge(buttonClass, "right-4 top-1/2 h-11 w-11 -translate-y-1/2 [@media(pointer:coarse)]:hidden")}>
                    <ChevronRight size={24} />
                </button>
            )}
            <button type="button" onClick={close} aria-label={t("common.close")} className={twMerge(buttonClass, "right-3 top-[calc(env(safe-area-inset-top)+0.5rem)] h-10 w-10")}>
                <X size={20} />
            </button>
        </div>,
        document.body,
    )
}

export default MediaViewer
