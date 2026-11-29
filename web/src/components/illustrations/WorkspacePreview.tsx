import React from "react";
import { motion, useReducedMotion } from "motion/react";
import { Calendar, Check, FileText, Hash, Map as MapIcon, Zap } from "lucide-react";

interface Props {
    /** Name typed in the setup form; shown live in the mock sidebar. */
    name: string;
    /** Shown in place of the name while the field is empty. */
    placeholder: string;
    className?: string;
}

const Bar: React.FC<{ className?: string }> = ({ className = "" }) => (
    <div className={`h-2 rounded-full bg-neutral-200 dark:bg-neutral-700 ${className}`} />
);

/**
 * A stylised mock of the app window that fills in as the user names their
 * first workspace: the sidebar header mirrors the typed name, and a couple of
 * floating cards hint at notes, automation and collaboration.
 */
const WorkspacePreview: React.FC<Props> = ({ name, placeholder, className }) => {
    const reduceMotion = useReducedMotion();
    const trimmed = name.trim();
    const initial = trimmed ? Array.from(trimmed)[0].toUpperCase() : "#";

    const float = (delay: number, distance = 6) =>
        reduceMotion
            ? {}
            : {
                  animate: { y: [0, -distance, 0] },
                  transition: { duration: 5, delay, repeat: Infinity, ease: "easeInOut" as const },
              };

    const nav = [
        { icon: FileText, active: true, w: "w-14" },
        { icon: Calendar, active: false, w: "w-10" },
        { icon: MapIcon, active: false, w: "w-12" },
        { icon: Zap, active: false, w: "w-9" },
    ];

    return (
        <div className={`relative ${className ?? ""}`} aria-hidden="true">
            {/* Main window */}
            <div className="relative rounded-2xl bg-white dark:bg-neutral-900 shadow-2xl ring-1 ring-black/5 dark:ring-white/10 overflow-hidden">
                {/* Title bar */}
                <div className="flex items-center gap-1.5 px-4 h-9 border-b border-neutral-100 dark:border-neutral-800">
                    <span className="w-2.5 h-2.5 rounded-full bg-neutral-200 dark:bg-neutral-700" />
                    <span className="w-2.5 h-2.5 rounded-full bg-neutral-200 dark:bg-neutral-700" />
                    <span className="w-2.5 h-2.5 rounded-full bg-neutral-200 dark:bg-neutral-700" />
                </div>

                <div className="flex h-72">
                    {/* Sidebar */}
                    <div className="w-40 shrink-0 border-r border-neutral-100 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-950/40 p-3 space-y-4">
                        <div className="flex items-center gap-2 rounded-lg bg-white dark:bg-neutral-900 ring-1 ring-black/5 dark:ring-white/10 p-1.5">
                            <motion.div
                                key={initial}
                                initial={reduceMotion ? false : { scale: 0.6, opacity: 0 }}
                                animate={{ scale: 1, opacity: 1 }}
                                className={`w-6 h-6 rounded-md flex items-center justify-center text-[11px] font-semibold shrink-0 transition-colors ${
                                    trimmed
                                        ? "bg-primary text-primary-foreground"
                                        : "bg-neutral-200 dark:bg-neutral-700 text-neutral-400"
                                }`}
                            >
                                {initial}
                            </motion.div>
                            <span
                                className={`truncate text-xs font-medium ${
                                    trimmed ? "text-neutral-900 dark:text-neutral-100" : "text-neutral-400"
                                }`}
                            >
                                {trimmed || placeholder}
                            </span>
                        </div>
                        <div className="space-y-1">
                            {nav.map(({ icon: Icon, active, w }, i) => (
                                <div
                                    key={i}
                                    className={`flex items-center gap-2 rounded-md px-2 py-1.5 ${
                                        active ? "bg-primary-100 dark:bg-primary-900" : ""
                                    }`}
                                >
                                    <Icon
                                        className={`!w-3.5 !h-3.5 ${active ? "text-primary" : "text-neutral-400 dark:text-neutral-500"}`}
                                    />
                                    <div
                                        className={`h-1.5 rounded-full ${w} ${
                                            active ? "bg-primary-300 dark:bg-primary-700" : "bg-neutral-200 dark:bg-neutral-700"
                                        }`}
                                    />
                                </div>
                            ))}
                        </div>
                        <div className="space-y-1 pt-1">
                            {["w-16", "w-12"].map((w, i) => (
                                <div key={i} className="flex items-center gap-2 px-2 py-1">
                                    <Hash className="!w-3 !h-3 text-neutral-300 dark:text-neutral-600" />
                                    <div className={`h-1.5 rounded-full bg-neutral-200 dark:bg-neutral-700 ${w}`} />
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* Note */}
                    <div className="flex-1 p-6 space-y-5 min-w-0">
                        <div className="space-y-2.5">
                            <div className="h-3.5 w-2/3 rounded-full bg-neutral-800/80 dark:bg-neutral-200/80" />
                            <div className="flex gap-1.5">
                                <span className="h-4 w-12 rounded-full bg-primary-100 ring-1 ring-inset ring-primary-200 dark:bg-primary-900 dark:ring-primary-800" />
                                <span className="h-4 w-9 rounded-full bg-amber-100 dark:bg-amber-500/15 ring-1 ring-inset ring-amber-500/20" />
                            </div>
                        </div>
                        <div className="space-y-2">
                            <Bar className="w-full" />
                            <Bar className="w-11/12" />
                            <Bar className="w-3/4" />
                        </div>
                        <div className="space-y-2.5">
                            {[true, true, false].map((done, i) => (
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
                                    <Bar
                                        className={`${["w-32", "w-24", "w-28"][i]} ${
                                            done ? "opacity-50" : ""
                                        }`}
                                    />
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            </div>

            {/* Floating: automation */}
            <motion.div
                {...float(0)}
                className="absolute -top-7 -right-8 w-44 rounded-xl bg-white dark:bg-neutral-900 shadow-xl ring-1 ring-black/5 dark:ring-white/10 p-3 space-y-2.5"
            >
                <div className="flex items-center gap-2">
                    <span className="w-7 h-7 rounded-lg bg-amber-100 dark:bg-amber-500/15 flex items-center justify-center">
                        <Zap className="!w-4 !h-4 text-amber-600 dark:text-amber-400" />
                    </span>
                    <Bar className="w-16" />
                </div>
                <div className="flex items-center gap-1.5 pl-1">
                    <span className="w-2 h-2 rounded-full bg-primary" />
                    <span className="h-px flex-1 bg-neutral-200 dark:bg-neutral-700" />
                    <span className="w-2 h-2 rounded-full bg-primary-300" />
                    <span className="h-px flex-1 bg-neutral-200 dark:bg-neutral-700" />
                    <span className="w-2 h-2 rounded-full ring-1 ring-primary-300" />
                </div>
            </motion.div>

            {/* Floating: collaborators */}
            <motion.div
                {...float(1.6, 5)}
                className="absolute -bottom-6 -left-8 flex items-center gap-3 rounded-xl bg-white dark:bg-neutral-900 shadow-xl ring-1 ring-black/5 dark:ring-white/10 px-3 py-2.5"
            >
                <div className="flex -space-x-2">
                    {["bg-primary", "bg-sky-500", "bg-rose-400"].map((c, i) => (
                        <span key={i} className={`w-7 h-7 rounded-full ${c} ring-2 ring-white dark:ring-neutral-900`} />
                    ))}
                </div>
                <div className="space-y-1.5">
                    <Bar className="w-14" />
                    <Bar className="w-9 !h-1.5" />
                </div>
            </motion.div>
        </div>
    );
};

export default WorkspacePreview;
