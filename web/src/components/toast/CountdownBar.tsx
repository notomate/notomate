import { useEffect, useRef } from "react"
import { cn } from "@/lib/utils"

/**
 * The bar along the top of a floating card that closes by itself. The bar is
 * the timer: `onEnd` runs when its animation ends, so pausing the animation
 * pauses the countdown too. Hovering or tabbing into the parent does that; the
 * parent must be `relative group overflow-hidden`.
 */
export function CountdownBar({ className, onEnd }: { className: string; onEnd: () => void }) {
  const bar = useRef<HTMLDivElement>(null)

  // Time spent in a background tab doesn't count: start over once it can be seen.
  useEffect(() => {
    const restart = () => {
      if (document.hidden) return
      bar.current?.getAnimations().forEach((animation) => { animation.currentTime = 0 })
    }
    document.addEventListener("visibilitychange", restart)
    return () => document.removeEventListener("visibilitychange", restart)
  }, [])

  return (
    <div className="absolute inset-x-0 top-0 h-1 bg-gray-100 dark:bg-neutral-700" aria-hidden>
      <div
        ref={bar}
        data-testid="countdown"
        className={cn(
          "h-full origin-left animate-countdown rtl:origin-right group-has-[:focus-visible]:[animation-play-state:paused]",
          // Touch screens keep a tapped element hovered, which would pause it for good.
          "[@media(hover:hover)]:group-hover:[animation-play-state:paused]",
          className,
        )}
        onAnimationEnd={() => { if (!document.hidden) onEnd() }}
      />
    </div>
  )
}
