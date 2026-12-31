import { CSSProperties, Ref, RefObject, useEffect, useRef, useState } from "react"
import { FileX, ImageOff, LoaderCircle, Music } from "lucide-react"
import { twMerge } from "tailwind-merge"
import { knownDimensions, viewerImageUrl } from "@/lib/image"
import { useVideoSrc } from "@/hooks/use-video-src"
import { ViewerItem } from "./context"

const Failed = ({ item }: { item: ViewerItem }) => {
    const Icon = item.type === "image" ? ImageOff : FileX
    return (
        <div data-media className="flex max-w-[80vw] flex-col items-center gap-3 text-white/70">
            <Icon size={40} />
            {item.name && <span dir="auto" className="max-w-full truncate text-sm">{item.name}</span>}
        </div>
    )
}

interface ImageSlideProps {
    item: ViewerItem
    /** Zoom and pan of the image; its box is measured through boxRef. */
    style?: CSSProperties
    className?: string
    zoomed: boolean
    boxRef?: Ref<HTMLDivElement>
}

/**
 * An image loaded in steps: the thumbnail already on the page, then a copy
 * sized to the screen, then the original once zoomed in. Each step fades in
 * over the previous one.
 */
export const ImageSlide = ({ item, style, className, zoomed, boxRef }: ImageSlideProps) => {
    const { src, name, width, height, placeholderSrc } = item
    const dims = knownDimensions(width, height)
    // Fixed on mount, so resizing the window doesn't download another copy.
    const [screenSrc] = useState(() => viewerImageUrl(src, width, height))
    const [screenLoaded, setScreenLoaded] = useState(false)
    const [originalLoaded, setOriginalLoaded] = useState(false)
    const [failed, setFailed] = useState(false)
    const [wantsOriginal, setWantsOriginal] = useState(false)

    useEffect(() => {
        if (zoomed) setWantsOriginal(true)
    }, [zoomed])

    if (failed) return <Failed item={item} />

    // Known dimensions fix the box up front: fitted to the screen, never
    // enlarged past the original. Otherwise the loaded image sets it.
    const fit: CSSProperties | undefined = dims && {
        width: `min(${dims.width}px, 100vw, calc(100dvh * ${dims.width / dims.height}))`,
        aspectRatio: `${dims.width} / ${dims.height}`,
    }
    const layer = "absolute inset-0 h-full w-full max-w-none"

    return (
        <>
            <div ref={boxRef} data-media className={twMerge("relative shrink-0", className)} style={{ ...fit, ...style }}>
                {dims && placeholderSrc && <img src={placeholderSrc} alt="" aria-hidden draggable={false} className={layer} />}
                <img
                    src={screenSrc}
                    alt={name ?? ""}
                    draggable={false}
                    onLoad={() => setScreenLoaded(true)}
                    onError={() => setFailed(true)}
                    className={twMerge(
                        "transition-opacity duration-300",
                        dims ? layer : "block max-h-[100dvh] max-w-[100vw]",
                        !screenLoaded && "opacity-0",
                    )}
                />
                {wantsOriginal && screenSrc !== src && (
                    <img
                        src={src}
                        alt=""
                        aria-hidden
                        draggable={false}
                        onLoad={() => setOriginalLoaded(true)}
                        className={twMerge(layer, "transition-opacity duration-300", !originalLoaded && "opacity-0")}
                    />
                )}
            </div>
            {!screenLoaded && !(dims && placeholderSrc) && (
                <LoaderCircle size={32} className="pointer-events-none absolute left-1/2 top-1/2 -ml-4 -mt-4 animate-spin text-white/70" />
            )}
        </>
    )
}

/** Plays when asked to once src is known, and pauses once another slide is shown. */
const usePlayback = (ref: RefObject<HTMLMediaElement>, active: boolean, autoPlay: boolean, src: string | undefined) => {
    const autoPlayRef = useRef(autoPlay)

    useEffect(() => {
        // The browser may refuse to play; the controls are there for that.
        if (src && autoPlayRef.current) ref.current?.play().catch(() => {})
    }, [ref, src])

    useEffect(() => {
        if (!active) ref.current?.pause()
    }, [ref, active])
}

interface PlayableSlideProps {
    item: ViewerItem
    active: boolean
    autoPlay: boolean
}

export const VideoSlide = ({ item, active, autoPlay }: PlayableSlideProps) => {
    const ref = useRef<HTMLVideoElement>(null)
    const [failed, setFailed] = useState(false)
    const src = useVideoSrc(item.src)
    usePlayback(ref, active, autoPlay, src)

    if (failed) return <Failed item={item} />
    return (
        <video
            ref={ref}
            data-media
            src={src}
            controls
            playsInline
            preload="metadata"
            tabIndex={active ? 0 : -1}
            aria-label={item.name}
            onError={() => setFailed(true)}
            className="max-h-[100dvh] max-w-[100vw] outline-none"
        />
    )
}

export const AudioSlide = ({ item, active, autoPlay }: PlayableSlideProps) => {
    const ref = useRef<HTMLAudioElement>(null)
    const [failed, setFailed] = useState(false)
    usePlayback(ref, active, autoPlay, item.src)

    if (failed) return <Failed item={item} />
    return (
        <div data-media className="flex w-[min(90vw,28rem)] flex-col items-center gap-6 rounded-2xl bg-neutral-800 p-6">
            <div className="flex aspect-square w-32 items-center justify-center rounded-2xl bg-white/10 text-white">
                <Music size={48} />
            </div>
            {item.name && <div dir="auto" className="line-clamp-2 max-w-full break-words text-center text-white">{item.name}</div>}
            <audio
                ref={ref}
                src={item.src}
                controls
                preload="metadata"
                tabIndex={active ? 0 : -1}
                aria-label={item.name}
                onError={() => setFailed(true)}
                className="w-full"
            />
        </div>
    )
}
