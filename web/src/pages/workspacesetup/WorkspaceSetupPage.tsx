import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useMutation } from "@tanstack/react-query";
import { createWorkspace } from "@/api/workspace";
import { signOut } from "@/api/auth";
import logo from "@/assets/app.svg";
import WorkspacePreview from "@/components/illustrations/WorkspacePreview";
import { useTranslation } from "react-i18next";
import { toast } from "@/stores/toast";
import { useWorkspaceStore } from "@/stores/workspace";
import { useCurrentUserStore } from "@/stores/current-user";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ArrowRight, LayoutGrid, Loader2, LogOut } from "lucide-react";
import Avatar from "@/components/avatar/Avatar";

const WorkspaceSetupPage: React.FC = () => {
    const [workspaceName, setWorkspaceName] = useState("");
    const { t } = useTranslation();
    const navigate = useNavigate();
    const { resetWorkspaces } = useWorkspaceStore();
    const { user, resetCurrentUser } = useCurrentUserStore();

    const createWorkspaceMutation = useMutation({
        mutationFn: () => createWorkspace({ name: workspaceName }),
        onSuccess: () => {
            resetWorkspaces();
            navigate("/");
        },
        onError: () => {
            toast.error(t("messages.networkError"));
        },
    });

    const signOutMutation = useMutation({
        mutationFn: () => signOut(),
        onSuccess: () => {
            resetWorkspaces();
            resetCurrentUser();
            navigate("/signin");
        },
    });

    const trimmedName = workspaceName.trim();
    const initial = trimmedName ? Array.from(trimmedName)[0].toUpperCase() : "#";

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!trimmedName) return;
        createWorkspaceMutation.mutate();
    };

    return (
        <div className="min-h-dvh flex bg-neutral-50 dark:bg-neutral-950">
            {/* Left branding panel */}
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

                <div className="relative z-10 grow flex items-center justify-center py-12">
                    <WorkspacePreview
                        name={workspaceName}
                        placeholder={t("pages.workspaceSetup.workspaceNamePlaceholder")}
                        className="w-full max-w-lg"
                    />
                </div>
            </div>

            {/* Right form panel */}
            <div className="flex-1 flex flex-col p-6 sm:p-12">
                <div className="flex justify-end">
                    {user && (
                        <button
                            type="button"
                            onClick={() => signOutMutation.mutate()}
                            disabled={signOutMutation.isPending}
                            className="group inline-flex items-center gap-2 rounded-full border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 pl-1 pr-3 py-1 text-sm text-neutral-700 dark:text-neutral-300 shadow-sm hover:border-neutral-300 dark:hover:border-neutral-700 transition-colors disabled:opacity-50"
                        >
                            <Avatar name={user.name ?? user.email} avatarUrl={user.avatar_url} size={24} />
                            <span className="max-w-[12rem] truncate">{user.name ?? user.email}</span>
                            {signOutMutation.isPending
                                ? <Loader2 className="!w-3.5 !h-3.5 animate-spin text-muted-foreground" />
                                : <LogOut className="!w-3.5 !h-3.5 text-muted-foreground group-hover:text-primary transition-colors" />}
                        </button>
                    )}
                </div>

                <div className="grow flex items-center justify-center">
                    <div className="w-full max-w-md space-y-8">
                        {/* Mobile logo */}
                        <div className="flex flex-col items-center gap-3 lg:hidden">
                            <div className="w-16 h-16 rounded-2xl bg-white dark:bg-neutral-900 shadow-md ring-1 ring-black/5 dark:ring-white/10 flex items-center justify-center p-2.5">
                                <img src={logo} className="w-full h-full object-contain dark:invert" alt="Notomate" />
                            </div>
                            <h1 className="text-2xl font-bold text-neutral-900 dark:text-white">Notomate</h1>
                        </div>

                        <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 shadow-sm p-6 sm:p-8 space-y-7">
                            <div className="space-y-4">
                                <div className="w-12 h-12 rounded-xl bg-primary-50 text-primary ring-1 ring-primary-200 dark:bg-primary-900 dark:text-primary-300 dark:ring-primary-800 flex items-center justify-center">
                                    <LayoutGrid className="!w-6 !h-6" />
                                </div>
                                <div className="space-y-1.5">
                                    <h2 className="text-2xl font-bold tracking-tight text-neutral-900 dark:text-white">
                                        {t("pages.workspaceSetup.createYourFirstWorkspace")}
                                    </h2>
                                    <p className="text-sm text-muted-foreground">
                                        {t("pages.workspaceSetup.pleaseEnterYourWorkspaceName")}
                                    </p>
                                </div>
                            </div>

                            <form onSubmit={handleSubmit} className="space-y-6">
                                <div className="space-y-2">
                                    <Label htmlFor="workspace-name">{t("pages.workspaceSetup.workspaceName")}</Label>
                                    <div className="relative">
                                        <div
                                            aria-hidden="true"
                                            className={`absolute left-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-sm font-semibold transition-colors ${
                                                trimmedName
                                                    ? "bg-primary text-primary-foreground"
                                                    : "bg-neutral-100 dark:bg-neutral-700 text-neutral-400"
                                            }`}
                                        >
                                            {initial}
                                        </div>
                                        <Input
                                            id="workspace-name"
                                            type="text"
                                            autoComplete="off"
                                            autoFocus
                                            maxLength={64}
                                            value={workspaceName}
                                            placeholder={t("pages.workspaceSetup.workspaceNamePlaceholder")}
                                            onChange={(e) => setWorkspaceName(e.target.value)}
                                            className="h-12 pl-12 text-base"
                                            required
                                        />
                                    </div>
                                </div>

                                <Button
                                    type="submit"
                                    size="lg"
                                    className="w-full"
                                    disabled={!trimmedName || createWorkspaceMutation.isPending}
                                >
                                    {createWorkspaceMutation.isPending
                                        ? <Loader2 className="!w-4 !h-4 animate-spin" />
                                        : null}
                                    {t("actions.create")}
                                    {!createWorkspaceMutation.isPending && <ArrowRight className="!w-4 !h-4" />}
                                </Button>
                            </form>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default WorkspaceSetupPage;
