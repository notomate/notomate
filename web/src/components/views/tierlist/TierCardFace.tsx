import { StickyNote } from "lucide-react"
import ProgressiveImage from "@/components/image/ProgressiveImage"
import { cn } from "@/lib/utils"
import type { TierCard } from "./tiers"

/** How a card looks, wherever it is shown. Every card has the same size, so rows don't jump while dragging. */
const TierCardFace = ({ card, className }: { card: TierCard; className?: string }) => {
    const { image, note } = card.data
    return (
        <span
            title={note ? `${card.title}\n${note}` : card.title}
            className={cn(
                "relative block w-20 h-20 sm:w-24 sm:h-24 rounded-md overflow-hidden select-none border border-neutral-200 dark:border-neutral-600 bg-white dark:bg-neutral-700 text-neutral-900 dark:text-neutral-100",
                className,
            )}
        >
            {image ? (
                <>
                    <ProgressiveImage src={image} alt="" cover variantWidth={320} draggable={false} className="w-full h-full" />
                    <span className="absolute inset-x-0 bottom-0 px-1 py-0.5 bg-black/60 text-white text-xs leading-tight text-center">
                        <span className="line-clamp-2 [overflow-wrap:anywhere]">{card.title}</span>
                    </span>
                </>
            ) : (
                <span className="flex w-full h-full items-center justify-center p-1.5 text-center">
                    <span className="text-sm leading-tight font-medium line-clamp-4 [overflow-wrap:anywhere]">{card.title}</span>
                </span>
            )}
            {note && (
                <span className="absolute top-1 right-1 grid place-items-center w-4 h-4 rounded bg-black/50 text-white">
                    <StickyNote size={10} />
                </span>
            )}
        </span>
    )
}

export default TierCardFace
