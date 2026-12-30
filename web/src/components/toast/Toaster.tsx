import { AnimationEvent, SyntheticEvent, useState } from "react"
import { useTranslation } from "react-i18next"
import { CheckCircle2, Info, X, XCircle } from "lucide-react"
import { cn } from "@/lib/utils"
import { ToastMessage, ToastType, useToastStore } from "@/stores/toast"
import { CountdownBar } from "./CountdownBar"

const STYLES: Record<ToastType, { Icon: typeof Info; icon: string; bar: string }> = {
  success: { Icon: CheckCircle2, icon: "text-green-600 dark:text-green-400", bar: "bg-green-500" },
  error: { Icon: XCircle, icon: "text-red-600 dark:text-red-400", bar: "bg-red-500" },
  info: { Icon: Info, icon: "text-blue-600 dark:text-blue-400", bar: "bg-blue-500" },
}

/** Where a toast enters from and leaves to: the top on phones, the right from md up. */
const SLIDE =
  "motion-safe:[--toast-y:-100%] motion-safe:md:[--toast-y:0] motion-safe:md:[--toast-x:100%]"

const stopPropagation = (e: SyntheticEvent) => e.stopPropagation()

function ToastItem({ toast }: { toast: ToastMessage }) {
  const { t } = useTranslation()
  const removeToast = useToastStore((s) => s.removeToast)
  const [leaving, setLeaving] = useState(false)
  const { Icon, icon, bar: barColor } = STYLES[toast.type]

  const close = () => setLeaving(true)

  const handleItemAnimationEnd = (e: AnimationEvent) => {
    if (leaving && e.target === e.currentTarget) removeToast(toast.id)
  }

  return (
    <li
      className={cn(
        "grid list-none",
        SLIDE,
        leaving ? "pointer-events-none animate-toast-out" : "pointer-events-auto animate-toast-in",
      )}
      onAnimationEnd={handleItemAnimationEnd}
    >
      <div className="min-h-0">
        <div className="px-3 pt-3 md:px-0 md:pt-2">
          <div
            className="group relative flex cursor-pointer touch-none items-start gap-3 overflow-hidden rounded-xl border border-gray-200 bg-white p-3 pt-4 shadow-lg dark:border-neutral-700 dark:bg-neutral-800"
            onClick={close}
            // A swipe ends without a click, so touches close on release.
            onPointerUp={(e) => { if (e.pointerType === "touch") close() }}
          >
            <CountdownBar className={barColor} onEnd={close} />
            <Icon size={20} className={cn("shrink-0", icon)} aria-hidden />
            <div className="min-w-0 flex-1 break-words text-sm">
              <div className="font-medium text-heading">{toast.title}</div>
              {toast.description && <div className="mt-0.5 text-muted-foreground">{toast.description}</div>}
            </div>
            <button
              type="button"
              aria-label={t("common.close")}
              className="-m-1 shrink-0 rounded-md p-1 text-icon transition-colors hover:bg-icon-hover focus-visible:ring-2 focus-visible:ring-primary"
            >
              <X size={16} />
            </button>
          </div>
        </div>
      </div>
    </li>
  )
}

/**
 * Shows the toasts of the toast store. Mounted once at the app root.
 *
 * Pointer events stop here so that clicking a toast doesn't count as a click
 * outside an open dialog or menu, and the mouse doesn't take focus from it.
 */
export function Toaster() {
  const toasts = useToastStore((s) => s.toasts)

  return (
    <ol
      aria-live="polite"
      aria-relevant="additions"
      className="flex w-full flex-col md:fixed md:bottom-4 md:right-4 md:z-toast md:w-80"
      onPointerDown={stopPropagation}
      onMouseDown={(e) => { e.preventDefault(); e.stopPropagation() }}
    >
      {toasts.map((toast) => <ToastItem key={toast.id} toast={toast} />)}
    </ol>
  )
}
