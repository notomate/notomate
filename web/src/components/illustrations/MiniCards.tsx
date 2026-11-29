import React from "react";
import { Calendar, MapPin } from "lucide-react";

/** Shared surface for the small cards that float around the illustrations. */
export const floatingCard = "rounded-xl bg-white dark:bg-neutral-900 shadow-xl ring-1 ring-black/5 dark:ring-white/10";

const Bar: React.FC<{ className?: string }> = ({ className = "" }) => (
    <div className={`h-2 rounded-full bg-neutral-200 dark:bg-neutral-700 ${className}`} />
);

// Day index (0-based, within a 5×7 month grid) → event chip colour.
const EVENTS: Record<number, string> = {
    3: "bg-primary-300 dark:bg-primary-600",
    9: "bg-amber-300 dark:bg-amber-500/70",
    17: "bg-sky-300 dark:bg-sky-500/70",
    18: "bg-sky-300 dark:bg-sky-500/70",
    25: "bg-rose-300 dark:bg-rose-500/70",
};
const TODAY = 12;

/** A small month view, echoing the app's calendar page. */
export const MiniCalendar: React.FC<{ className?: string }> = ({ className = "" }) => (
    <div className={`${floatingCard} p-3 space-y-2 ${className}`}>
        <div className="flex items-center gap-2">
            <span className="w-6 h-6 rounded-md bg-primary-50 dark:bg-primary-900 flex items-center justify-center">
                <Calendar className="!w-3.5 !h-3.5 text-primary dark:text-primary-300" />
            </span>
            <Bar className="w-14" />
        </div>
        <div className="grid grid-cols-7 gap-[3px]">
            {Array.from({ length: 7 }, (_, i) => (
                <span key={`h${i}`} className="h-1 mx-1 rounded-full bg-neutral-200 dark:bg-neutral-700" />
            ))}
            {Array.from({ length: 35 }, (_, i) => (
                <span
                    key={i}
                    className={`h-5 rounded-[4px] p-[3px] flex flex-col justify-end ${
                        i === TODAY
                            ? "ring-1 ring-inset ring-primary bg-primary-50 dark:bg-primary-900"
                            : "bg-neutral-50 dark:bg-neutral-800/60"
                    }`}
                >
                    {EVENTS[i] && <span className={`h-1 rounded-full ${EVENTS[i]}`} />}
                </span>
            ))}
        </div>
    </div>
);

/** A small map tile with streets and a pinned note, echoing the map page. */
export const MiniMap: React.FC<{ className?: string }> = ({ className = "" }) => (
    <div className={`${floatingCard} p-1.5 ${className}`}>
        <div className="relative h-28 rounded-lg overflow-hidden bg-[#eef1ec] dark:bg-neutral-800">
            <svg viewBox="0 0 160 112" preserveAspectRatio="none" className="absolute inset-0 w-full h-full">
                {/* Park and river */}
                <rect x="96" y="6" width="54" height="36" rx="6" className="fill-emerald-200/80 dark:fill-emerald-900/60" />
                <path d="M-5 92 C 30 78, 55 104, 90 90 S 140 70, 170 80" fill="none" strokeWidth="9"
                      className="stroke-sky-200 dark:stroke-sky-900/70" />
                {/* Streets */}
                <g className="stroke-white dark:stroke-neutral-600" fill="none" strokeLinecap="round">
                    <path d="M0 56 H160" strokeWidth="6" />
                    <path d="M62 0 V112" strokeWidth="6" />
                    <path d="M0 22 L 160 40" strokeWidth="3.5" />
                    <path d="M118 0 L 104 112" strokeWidth="3.5" />
                    <path d="M20 0 V112" strokeWidth="2.5" />
                </g>
            </svg>
            {/* Pin */}
            <div className="absolute left-[39%] top-[50%] -translate-x-1/2 -translate-y-full flex flex-col items-center">
                <MapPin className="!w-7 !h-7 text-primary fill-primary-100 dark:fill-primary-900 drop-shadow" strokeWidth={2.2} />
                <span className="-mt-1 w-3 h-1 rounded-full bg-black/20" />
            </div>
            {/* Pinned note */}
            <div className="absolute left-[52%] top-[14%] rounded-md bg-white dark:bg-neutral-900 shadow ring-1 ring-black/5 dark:ring-white/10 px-2 py-1.5 space-y-1">
                <Bar className="w-12 !h-1.5" />
                <Bar className="w-8 !h-1.5" />
            </div>
        </div>
    </div>
);
