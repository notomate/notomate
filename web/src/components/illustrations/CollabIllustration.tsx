import React from "react";
import { motion, useReducedMotion } from "motion/react";
import { Check, MessageCircle } from "lucide-react";
import { MiniCalendar, MiniMap, floatingCard as card } from "./MiniCards";

const Bar: React.FC<{ className?: string }> = ({ className = "" }) => (
    <div className={`h-2 rounded-full bg-neutral-200 dark:bg-neutral-700 ${className}`} />
);

/** A coloured pointer with a name tag, like a collaborator's live cursor. */
const Cursor: React.FC<{ color: string; tag: string }> = ({ color, tag }) => (
    <div className="flex items-start">
        <svg width="16" height="18" viewBox="0 0 16 18" className={color}>
            <path
                d="M1 1l13 7.2-5.9 1.6L5.4 16z"
                fill="currentColor"
                stroke="white"
                strokeWidth="1.4"
                strokeLinejoin="round"
            />
        </svg>
        <span className={`mt-3.5 -ml-1 h-4 ${tag} rounded-full rounded-tl-sm bg-current ${color}`} />
    </div>
);

/**
 * Sign-in / sign-up artwork: a shared note being edited by two live
 * cursors, with small cards for the calendar, an automation and a comment
 * drifting around it. Purely decorative.
 */
const CollabIllustration: React.FC<{ className?: string }> = ({ className }) => {
    const reduceMotion = useReducedMotion();

    const float = (delay: number, distance = 6) =>
        reduceMotion
            ? {}
            : {
                  animate: { y: [0, -distance, 0] },
                  transition: { duration: 5, delay, repeat: Infinity, ease: "easeInOut" as const },
              };

    const wander = (path: { x: number[]; y: number[] }, duration: number) =>
        reduceMotion
            ? {}
            : {
                  animate: path,
                  transition: { duration, repeat: Infinity, ease: "easeInOut" as const },
              };

    return (
        <div className={`relative ${className ?? ""}`} aria-hidden="true">
            {/* Shared note */}
            <div className="relative mx-auto w-[78%] rounded-2xl bg-white dark:bg-neutral-900 shadow-2xl ring-1 ring-black/5 dark:ring-white/10 p-7 space-y-5">
                <div className="flex items-center justify-between">
                    <div className="h-3.5 w-1/2 rounded-full bg-neutral-800/80 dark:bg-neutral-200/80" />
                    <div className="flex -space-x-1.5">
                        <span className="w-6 h-6 rounded-full bg-primary ring-2 ring-white dark:ring-neutral-900" />
                        <span className="w-6 h-6 rounded-full bg-sky-500 ring-2 ring-white dark:ring-neutral-900" />
                        <span className="w-6 h-6 rounded-full bg-rose-400 ring-2 ring-white dark:ring-neutral-900" />
                    </div>
                </div>

                <div className="space-y-2">
                    <Bar className="w-full" />
                    <div className="flex items-center gap-1.5">
                        <Bar className="w-1/3" />
                        <div className="h-2 w-1/4 rounded-full bg-amber-200 dark:bg-amber-500/40" />
                        <Bar className="flex-1" />
                    </div>
                    <Bar className="w-4/5" />
                </div>

                <div className="relative h-24 rounded-xl overflow-hidden bg-gradient-to-b from-sky-100 to-sky-50 dark:from-sky-950 dark:to-neutral-900 ring-1 ring-inset ring-black/5 dark:ring-white/10">
                    <span className="absolute right-6 top-4 w-5 h-5 rounded-full bg-amber-300 dark:bg-amber-400/80" />
                    <svg viewBox="0 0 200 60" preserveAspectRatio="none" className="absolute inset-x-0 bottom-0 w-full h-3/4">
                        <path d="M0 60 L0 38 L40 12 L72 36 L104 8 L150 44 L172 30 L200 46 L200 60 Z" className="fill-primary-200 dark:fill-primary-800" />
                        <path d="M0 60 L0 48 L52 30 L96 50 L140 34 L200 54 L200 60 Z" className="fill-primary-300 dark:fill-primary-700" />
                    </svg>
                </div>

                <div className="space-y-2.5">
                    {[true, false].map((done, i) => (
                        <div key={i} className="flex items-center gap-2.5">
                            <span
                                className={`w-4 h-4 rounded flex items-center justify-center shrink-0 ${
                                    done
                                        ? "bg-primary text-primary-foreground"
                                        : "ring-1 ring-inset ring-neutral-300 dark:ring-neutral-600"
                                }`}
                            >
                                {done && <Check className="!w-3 !h-3" strokeWidth={3} />}
                            </span>
                            <Bar className={`${i ? "w-28" : "w-36 opacity-50"}`} />
                        </div>
                    ))}
                </div>

                {/* Live cursors */}
                <motion.div
                    className="absolute left-[38%] top-[30%]"
                    {...wander({ x: [0, 28, 10, 0], y: [0, 6, 22, 0] }, 9)}
                >
                    <Cursor color="text-sky-500" tag="w-12" />
                </motion.div>
                <motion.div
                    className="absolute left-[62%] top-[78%]"
                    {...wander({ x: [0, -24, -8, 0], y: [0, -10, 4, 0] }, 11)}
                >
                    <Cursor color="text-rose-400" tag="w-10" />
                </motion.div>
            </div>

            {/* Floating: calendar */}
            <motion.div {...float(0)} className="absolute -top-40 -left-2">
                <MiniCalendar className="w-44" />
            </motion.div>

            {/* Floating: map */}
            <motion.div {...float(1.2, 5)} className="absolute -bottom-10 -right-8">
                <MiniMap className="w-48" />
            </motion.div>

            {/* Floating: comment */}
            <motion.div
                {...float(2.4, 5)}
                className={`absolute -bottom-8 left-4 flex items-start gap-2.5 px-3 py-2.5 ${card}`}
            >
                <span className="w-7 h-7 rounded-full bg-sky-500 shrink-0" />
                <div className="space-y-1.5 pt-1">
                    <Bar className="w-24" />
                    <Bar className="w-16" />
                </div>
                <MessageCircle className="!w-3.5 !h-3.5 text-neutral-300 dark:text-neutral-600 ml-1 mt-0.5" />
            </motion.div>
        </div>
    );
};

export default CollabIllustration;
