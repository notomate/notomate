import i18n, { type BackendModule, type ResourceKey } from 'i18next';
import { initReactI18next } from 'react-i18next';
import LanguageDetector from 'i18next-browser-languagedetector';
import en from './locales/en';

// English is bundled as the fallback for missing keys; the others load on demand.
const localeLoaders: Record<string, () => Promise<{ default: ResourceKey }>> = {
  'zh-TW': () => import('./locales/zh-TW'),
  'zh-CN': () => import('./locales/zh-CN'),
  es: () => import('./locales/es'),
  fr: () => import('./locales/fr'),
  ar: () => import('./locales/ar'),
  'pt-BR': () => import('./locales/pt-BR'),
  de: () => import('./locales/de'),
  ja: () => import('./locales/ja'),
  ko: () => import('./locales/ko'),
  ru: () => import('./locales/ru'),
  it: () => import('./locales/it'),
};

const supportedLngs = ['en', ...Object.keys(localeLoaders)];

const localeBackend: BackendModule = {
  type: 'backend',
  init: () => {},
  read: (lng, _ns, callback) => {
    const load = localeLoaders[lng];
    if (!load) return callback(new Error(`No locale: ${lng}`), false);
    load().then((m) => callback(null, m.default), (e) => callback(e, false));
  },
};

const chineseVariants: Record<string, string> = {
  'zh-HK': 'zh-TW',
  'zh-MO': 'zh-TW',
  'zh-Hant': 'zh-TW',
  'zh-SG': 'zh-CN',
  'zh-Hans': 'zh-CN',
};

const toSupportedLng = (lng: string) => {
  if (supportedLngs.includes(lng)) return lng;
  const variant = Object.keys(chineseVariants).find((k) => lng.startsWith(k));
  return variant ? chineseVariants[variant] : lng.split('-')[0];
};

/** Settles once the detected language has loaded (or failed, leaving English). */
export const i18nReady = i18n
  .use(localeBackend)
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources: { en: { translation: en } },
    partialBundledLanguages: true,
    fallbackLng: 'en',
    supportedLngs,
    detection: {
      // i18next prefers any exact match over a base-language match, so with
      // navigator.languages = ['en-US', 'zh-TW'] it would pick zh-TW. Reduce
      // unsupported regional codes to their base so the browser's order wins.
      convertDetectedLanguage: toSupportedLng,
    },
    interpolation: {
      escapeValue: false,
    },
  });

export default i18n;
