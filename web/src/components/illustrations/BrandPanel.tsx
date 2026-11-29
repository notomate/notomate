import React from "react";
import logo from "@/assets/app.svg";

/**
 * The left half of the auth and onboarding pages: a dotted, softly lit
 * backdrop with the logo in the corner and an illustration in the middle.
 * Hidden below the lg breakpoint, where pages show their own compact logo.
 */
const BrandPanel: React.FC<{ children: React.ReactNode }> = ({ children }) => (
    <div className="hidden lg:flex lg:w-1/2 relative overflow-hidden flex-col bg-neutral-100 dark:bg-neutral-900/60 border-r border-neutral-200/70 dark:border-neutral-800 p-12">
        {/* Dotted grid, faded toward the edges */}
        <div
            className="absolute inset-0 text-neutral-300 dark:text-neutral-700 [mask-image:radial-gradient(ellipse_at_center,black_30%,transparent_75%)]"
            style={{ backgroundImage: "radial-gradient(currentColor 1px, transparent 1px)", backgroundSize: "22px 22px" }}
        />
        {/* Soft brand glows */}
        <div className="absolute -top-24 -left-24 w-96 h-96 rounded-full bg-primary opacity-[0.12] dark:opacity-20 blur-3xl" />
        <div className="absolute -bottom-32 -right-16 w-[28rem] h-[28rem] rounded-full bg-primary opacity-[0.08] dark:opacity-15 blur-3xl" />

        <div className="relative z-10 flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-white dark:bg-neutral-900 shadow-sm ring-1 ring-black/5 dark:ring-white/10 flex items-center justify-center p-1.5">
                <img src={logo} className="w-full h-full object-contain dark:invert" alt="Notomate" />
            </div>
            <span className="text-lg font-semibold tracking-tight text-neutral-900 dark:text-white">Notomate</span>
        </div>

        <div className="relative z-10 grow flex items-center justify-center py-12">{children}</div>
    </div>
);

export default BrandPanel;
