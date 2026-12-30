import React, { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { signIn } from '@/api/auth';
import logo from '@/assets/app.svg'
import BrandPanel from '@/components/illustrations/BrandPanel';
import CollabIllustration from '@/components/illustrations/CollabIllustration';
import ProviderButtons from '@/components/signinproviders/ProviderButtons';
import ProviderError from '@/components/signinproviders/ProviderError';
import ProjectInfo from '@/components/ProjectInfo';
import { useTranslation } from 'react-i18next';
import { toast } from '@/stores/toast';
import { useCurrentUserStore } from '@/stores/current-user';
import { useTheme } from '@/providers/Theme';
import i18n from '@/i18n';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Loader2, Eye, EyeOff } from 'lucide-react';

const SignIn: React.FC = () => {
    const { t } = useTranslation();
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [showForgot, setShowForgot] = useState(false);
    const [showPassword, setShowPassword] = useState(false);
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();
    const { fetchUser } = useCurrentUserStore();
    const { setTheme, setPrimaryColor } = useTheme()!;

    const signInMutation = useMutation({
        mutationFn: signIn,
        onSuccess: async () => {
            const currentUser = await fetchUser();
            if (currentUser?.preferences) {
                if (currentUser.preferences.lang) i18n.changeLanguage(currentUser.preferences.lang);
                if (currentUser.preferences.theme) setTheme(currentUser.preferences.theme);
                if (currentUser.preferences.primaryColor) setPrimaryColor(currentUser.preferences.primaryColor);
            }
            // Only the OAuth consent page sends people here to come back.
            const next = searchParams.get('next');
            navigate(next?.startsWith('/oauth/authorize?') ? next : '/');
        },
        onError: (error: any) => {
            const errorMessage = error?.response?.data?.error || '';
            if (errorMessage.toLowerCase().includes('disabled')) {
                toast.error(t("messages.accountDisabled"));
            } else if (error?.response?.status === 429) {
                const minutes = Math.ceil(Number(error.response.headers["retry-after"]) / 60);
                toast.error(minutes > 1 ? t("messages.signInLocked", { minutes }) : t("messages.tooManyAttempts"));
            } else {
                toast.error(t("messages.signInFailed"));
            }
        },
    });

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        signInMutation.mutate({ email, password });
    };

    return (
        <div className="min-h-dvh flex bg-neutral-50 dark:bg-neutral-950">
            {/* Left branding panel */}
            <BrandPanel>
                <CollabIllustration className="w-full max-w-lg" />
            </BrandPanel>

            {/* Right form panel */}
            <div className="flex-1 flex items-center justify-center p-6 sm:p-12">
                <div className="w-full max-w-sm space-y-8">
                    {/* Mobile logo */}
                    <div className="flex flex-col items-center gap-3 lg:hidden">
                        <div className="w-16 h-16 rounded-2xl bg-white dark:bg-neutral-900 shadow-md ring-1 ring-black/5 dark:ring-white/10 flex items-center justify-center p-2.5">
                            <img src={logo} className="w-full h-full object-contain dark:invert" alt="Notomate" />
                        </div>
                        <h1 className="text-2xl font-bold text-neutral-900 dark:text-white">Notomate</h1>
                    </div>

                    <div className="space-y-2">
                        <h2 className="text-2xl font-bold text-neutral-900 dark:text-white">
                            {t('actions.signin')}
                        </h2>
                        <p className="text-sm text-muted-foreground">
                            {t("pages.signin.noAccount")}{' '}
                            <a href="/signup" className="font-semibold text-primary hover:text-primary-hover transition-colors">
                                {t("actions.signup")}
                            </a>
                        </p>
                    </div>

                    <ProviderError />

                    <form onSubmit={handleSubmit} className="space-y-5">
                        <div className="space-y-2">
                            <Label htmlFor="email">{t("form.email")}</Label>
                            <Input
                                id="email"
                                type="email"
                                autoComplete="email"
                                value={email}
                                placeholder={t("form.email")}
                                onChange={(e) => setEmail(e.target.value)}
                                required
                            />
                        </div>

                        <div className="space-y-2">
                            <Label htmlFor="password">{t("form.password")}</Label>
                            <div className="relative">
                                <Input
                                    id="password"
                                    type={showPassword ? "text" : "password"}
                                    autoComplete="current-password"
                                    value={password}
                                    placeholder="••••••••"
                                    onChange={(e) => setPassword(e.target.value)}
                                    required
                                    className="pe-10"
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowPassword(!showPassword)}
                                    className="absolute end-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-neutral-700 dark:hover:text-neutral-300 transition-colors"
                                >
                                    {showPassword ? <EyeOff className="!w-4 !h-4" /> : <Eye className="!w-4 !h-4" />}
                                </button>
                            </div>
                        </div>

                        <Button
                            type="submit"
                            size="lg"
                            className="w-full"
                            disabled={signInMutation.isPending}
                        >
                            {signInMutation.isPending && <Loader2 className="!w-4 !h-4 animate-spin" />}
                            {t('actions.signin')}
                        </Button>

                        {/* The server sends no email; an administrator makes the reset link. */}
                        <div className="text-center text-sm text-muted-foreground" aria-live="polite">
                            {showForgot ? t("passwordReset.askAdmin") : (
                                <button type="button" onClick={() => setShowForgot(true)} className="hover:text-primary transition-colors">
                                    {t("passwordReset.forgot")}
                                </button>
                            )}
                        </div>
                    </form>

                    <ProviderButtons />

                    <div className="text-center">
                        <a
                            href="/explore"
                            className="text-sm text-muted-foreground hover:text-primary transition-colors"
                        >
                            {t("pages.signin.continueAsGuest")} →
                        </a>
                    </div>
                    <ProjectInfo showVersion />
                </div>
            </div>
        </div>
    );
};

export default SignIn;
