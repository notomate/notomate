import { useEffect, useRef } from "react"
import { useTranslation } from "react-i18next"
import { Check, Moon, Sun } from "lucide-react"
import type { User } from "@/api/user"
import SettingsCard from "@/components/settings/SettingsCard"
import SettingsRow from "@/components/settings/SettingsRow"
import { SelectField } from "@/components/ui/select-field"
import { LANGUAGE_NATIVE_NAMES } from "@/lib/languages"
import { cn } from "@/lib/utils"
import { DEFAULT_PRIMARY_COLOR, useTheme, type Theme } from "@/providers/Theme"
import { useCurrentUserStore } from "@/stores/current-user"
import { toast } from "@/stores/toast"

const PRESET_COLORS = [
    { name: 'Notomate', value: DEFAULT_PRIMARY_COLOR },
    { name: 'Orange', value: '#f97316' },
    { name: 'Blue', value: '#3b82f6' },
    { name: 'Green', value: '#22c55e' },
    { name: 'Purple', value: '#a855f7' },
    { name: 'Pink', value: '#ec4899' },
    { name: 'Red', value: '#ef4444' },
    { name: 'Indigo', value: '#6366f1' },
    { name: 'Teal', value: '#14b8a6' },
]

// Dragging in the color picker changes the color many times a second.
const SAVE_DELAY_MS = 400

// Preferences that are on until switched off.
const SWITCHES = ['deleteBlankNotes', 'autoLoadEmbeds'] as const
type Switch = typeof SWITCHES[number]

const PreferencesSection = ({ user }: { user: User }) => {
    const { t, i18n } = useTranslation()
    const { theme, setTheme, primaryColor, setPrimaryColor } = useTheme()!
    const savePreferences = useCurrentUserStore((s) => s.savePreferences)
    const pendingRef = useRef<{ timer: number; save: () => void } | null>(null)

    // What is on screen, for a delayed save: the sidebar can change these too.
    const currentRef = useRef({ theme, primaryColor })
    useEffect(() => {
        currentRef.current = { theme, primaryColor }
    }, [theme, primaryColor])

    // Every change applies at once and is saved to the account shortly after.
    const scheduleSave = () => {
        if (pendingRef.current) clearTimeout(pendingRef.current.timer)
        const save = () => {
            pendingRef.current = null
            savePreferences({ lang: i18n.language, ...currentRef.current })
                .catch(() => toast.error(t("messages.settingsUpdateFailed")))
        }
        pendingRef.current = { save, timer: window.setTimeout(save, SAVE_DELAY_MS) }
    }

    // Leaving the page must not lose the last change.
    useEffect(() => () => {
        if (!pendingRef.current) return
        clearTimeout(pendingRef.current.timer)
        pendingRef.current.save()
    }, [])

    const changeLanguage = (lang: string) => {
        i18n.changeLanguage(lang)
        scheduleSave()
    }

    const changeTheme = (next: Theme) => {
        setTheme(next)
        scheduleSave()
    }

    const changeColor = (color: string) => {
        setPrimaryColor(color)
        scheduleSave()
    }

    const toggle = (key: Switch) => {
        const on = user.preferences?.[key] !== false
        savePreferences({ [key]: !on }).catch(() => {
            // The switch must show what the server will do.
            useCurrentUserStore.setState((s) => s.user
                ? { user: { ...s.user, preferences: { ...s.user.preferences, [key]: on } } }
                : s)
            toast.error(t("messages.settingsUpdateFailed"))
        })
    }

    const languages = (i18n.options.supportedLngs || []).filter((lng) => lng !== "cimode")
    const themes = [
        { value: "light" as const, label: t("pages.preferences.themeLight"), icon: Sun },
        { value: "dark" as const, label: t("pages.preferences.themeDark"), icon: Moon },
    ]
    const selectedColor = primaryColor.toLowerCase()

    return (
        <>
            <SettingsCard title={`${t("pages.preferences.language")} & ${t("pages.preferences.theme")}`}>
                <div className="divide-y divide-neutral-200 dark:divide-neutral-700">
                    <SettingsRow label={t("pages.preferences.language")}>
                        <SelectField
                            value={i18n.language}
                            onChange={changeLanguage}
                            aria-label={t("pages.preferences.language")}
                            className="h-10 rounded-xl text-sm sm:max-w-xs"
                            options={languages.map((lng) => ({ value: lng, label: LANGUAGE_NATIVE_NAMES[lng] ?? lng }))}
                        />
                    </SettingsRow>

                    <SettingsRow label={t("pages.preferences.theme")}>
                        <div
                            role="group"
                            aria-label={t("pages.preferences.theme")}
                            className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-neutral-100 dark:bg-neutral-900 sm:max-w-xs"
                        >
                            {themes.map(({ value, label, icon: Icon }) => (
                                <button
                                    key={value}
                                    type="button"
                                    aria-pressed={theme === value}
                                    onClick={() => changeTheme(value)}
                                    className={cn(
                                        "h-9 flex items-center justify-center gap-2 rounded-lg text-sm transition-colors focus-visible:ring-2 focus-visible:ring-primary/50",
                                        theme === value
                                            ? "bg-white dark:bg-neutral-700 font-medium text-heading shadow-sm"
                                            : "text-muted-foreground hover:text-heading",
                                    )}
                                >
                                    <Icon size={16} />
                                    {label}
                                </button>
                            ))}
                        </div>
                    </SettingsRow>

                    <SettingsRow label={t("pages.preferences.primaryColor")}>
                        <div className="flex flex-col gap-4">
                            <div className="flex flex-wrap gap-3">
                                {PRESET_COLORS.map((color) => (
                                    <button
                                        key={color.value}
                                        type="button"
                                        onClick={() => changeColor(color.value)}
                                        aria-pressed={selectedColor === color.value}
                                        aria-label={color.name}
                                        title={color.name}
                                        className={cn(
                                            "w-8 h-8 rounded-full grid place-items-center ring-offset-2 ring-offset-white dark:ring-offset-neutral-800 transition-transform hover:scale-110 focus-visible:ring-2 focus-visible:ring-neutral-400",
                                            selectedColor === color.value && "ring-2 ring-neutral-500 dark:ring-neutral-300",
                                        )}
                                        style={{ backgroundColor: color.value }}
                                    >
                                        {selectedColor === color.value && <Check className="text-white" size={16} />}
                                    </button>
                                ))}
                            </div>
                            <label className="w-fit flex items-center gap-3 text-sm text-muted-foreground cursor-pointer">
                                {t("pages.preferences.customColor")}
                                <input
                                    type="color"
                                    value={primaryColor}
                                    onChange={(e) => changeColor(e.target.value)}
                                    className="w-12 h-8 rounded border border-neutral-200 dark:border-neutral-700 bg-transparent cursor-pointer"
                                />
                                <span className="font-mono">{primaryColor.toUpperCase()}</span>
                            </label>
                        </div>
                    </SettingsRow>
                </div>
            </SettingsCard>
            {SWITCHES.map((key) => {
                const on = user.preferences?.[key] !== false
                return (
                    <SettingsCard
                        key={key}
                        title={t(`pages.preferences.${key}`)}
                        description={t(`pages.preferences.${key}Description`)}
                        action={
                            <button
                                type="button"
                                role="switch"
                                aria-checked={on}
                                aria-label={t(`pages.preferences.${key}`)}
                                onClick={() => toggle(key)}
                                className={cn(
                                    "w-9 h-5 rounded-full p-0.5 transition-colors focus-visible:ring-2 focus-visible:ring-primary/50",
                                    on ? "bg-primary" : "bg-gray-300 dark:bg-neutral-600",
                                )}
                            >
                                <span className={cn("block w-4 h-4 rounded-full bg-white transition-transform", on && "translate-x-4 rtl:-translate-x-4")} />
                            </button>
                        }
                    />
                )
            })}
        </>
    )
}

export default PreferencesSection
