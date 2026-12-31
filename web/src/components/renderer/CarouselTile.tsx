import { MouseEventHandler, Ref } from "react"
import { Music, Play } from "lucide-react"
import ProgressiveImage from "@/components/image/ProgressiveImage"
import { useVideoSrc } from "@/hooks/use-video-src"
import { CarouselItem } from "@/components/editor/extensions/carouselnode/types"

const VideoThumbnail = ({ src, onSize }: { src: string; onSize: (width: number, height: number) => void }) => {
    const videoSrc = useVideoSrc(src)
    return (
        <video
            // The time fragment makes iOS show a frame instead of nothing.
            src={videoSrc && `${videoSrc}#t=0.001`}
            className="pointer-events-none h-full w-full object-cover"
            muted
            playsInline
            preload="metadata"
            tabIndex={-1}
            onLoadedMetadata={e => onSize(e.currentTarget.videoWidth, e.currentTarget.videoHeight)}
        />
    )
}

interface CarouselTileProps {
    item: CarouselItem
    variantWidth: number
    /** Called with the picture's size once it is known. */
    onSize: (width: number, height: number) => void
    onClick?: MouseEventHandler<HTMLElement>
    ref?: Ref<HTMLElement>
}

/** Thumbnail of a carousel item; videos and audio play in the viewer. */
const CarouselTile = ({ item, variantWidth, onSize, onClick, ref }: CarouselTileProps) => {
    if (item.type === "image") {
        return (
            <ProgressiveImage
                ref={ref}
                onClick={onClick}
                cover
                variantWidth={variantWidth}
                src={item.src}
                alt={item.name}
                draggable={false}
                className="w-full h-full cursor-zoom-in"
                onLoad={onSize}
            />
        )
    }
    return (
        <button ref={ref as Ref<HTMLButtonElement>} type="button" onClick={onClick} aria-label={item.name} className="group relative block h-full w-full">
            {item.type === "video" ? (
                <VideoThumbnail src={item.src} onSize={onSize} />
            ) : (
                <span className="flex h-full w-full flex-col items-center justify-end p-3 text-gray-700 dark:text-gray-300">
                    <span className="flex max-w-full items-center gap-1.5 text-sm">
                        <Music size={14} className="shrink-0" />
                        <span dir="auto" className="truncate">{item.name}</span>
                    </span>
                </span>
            )}
            <span className="absolute left-1/2 top-1/2 flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-black/50 text-white transition-colors group-hover:bg-black/70">
                <Play size={20} className="ml-0.5 fill-current" />
            </span>
        </button>
    )
}

export default CarouselTile
