import React from "react";
import { Calendar, MapPin } from "lucide-react";
import { useTranslation } from "react-i18next";

/** Shared surface for the small cards that float around the illustrations. */
export const floatingCard = "rounded-xl bg-white dark:bg-neutral-900 shadow-xl ring-1 ring-black/5 dark:ring-white/10";

const Bar: React.FC<{ className?: string }> = ({ className = "" }) => (
    <div className={`h-2 rounded-full bg-neutral-200 dark:bg-neutral-700 ${className}`} />
);

/** A single calendar event: an icon and a line of placeholder text. */
export const MiniCalendar: React.FC<{ className?: string }> = ({ className = "" }) => {
    const { t } = useTranslation();
    return (
        <div className={`${floatingCard} inline-flex items-center gap-2.5 px-3 py-2.5 ${className}`}>
            <span className="w-8 h-8 rounded-lg bg-primary-50 dark:bg-primary-900 flex items-center justify-center shrink-0">
                <Calendar className="!w-4 !h-4 text-primary dark:text-primary-300" />
            </span>
            <span className="text-sm font-medium text-neutral-700 dark:text-neutral-200 whitespace-nowrap">
                10:00 {t("illustrations.weeklySync")}
            </span>
        </div>
    );
};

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
