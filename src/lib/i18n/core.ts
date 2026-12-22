// src/lib/i18n/core.ts
// Language registry and translation helpers. Safe to import from server and
// client code alike (no next/headers here).
//
// How translation works
// ─────────────────────
// English and Spanish are authored inline, as before ({ en, es } objects and
// per-language i18n dictionaries). The other languages are looked up in
// src/lib/i18n/locales/<lang>.json, keyed by the English source string, so a
// native-speaker reviewer can correct a language by editing one flat file.
// Course content stored in Supabase carries its own keys ({ en, es, pt, … })
// and is read directly; anything missing falls back to English.

import pt from './locales/pt.json';
import trDict from './locales/tr.json';
import zh from './locales/zh.json';
import ja from './locales/ja.json';
import ko from './locales/ko.json';
import ru from './locales/ru.json';
import ar from './locales/ar.json';

export const LANGUAGES = ['en', 'es', 'pt', 'tr', 'zh', 'ja', 'ko', 'ru', 'ar'] as const;
export type Language = (typeof LANGUAGES)[number];
export type ExtraLanguage = Exclude<Language, 'en' | 'es'>;

export const DEFAULT_LANGUAGE: Language = 'en';

export const LANGUAGE_META: Record<
  Language,
  { label: string; nativeName: string; englishName: string; locale: string }
> = {
  en: { label: 'EN', nativeName: 'English', englishName: 'English', locale: 'en-US' },
  es: { label: 'ES', nativeName: 'Español', englishName: 'Spanish', locale: 'es-ES' },
  pt: { label: 'PT', nativeName: 'Português', englishName: 'Portuguese', locale: 'pt-BR' },
  tr: { label: 'TR', nativeName: 'Türkçe', englishName: 'Turkish', locale: 'tr-TR' },
  zh: { label: '中文', nativeName: '中文（简体）', englishName: 'Chinese (Simplified)', locale: 'zh-CN' },
  ja: { label: '日本語', nativeName: '日本語', englishName: 'Japanese', locale: 'ja-JP' },
  ko: { label: '한국어', nativeName: '한국어', englishName: 'Korean', locale: 'ko-KR' },
  ru: { label: 'RU', nativeName: 'Русский', englishName: 'Russian', locale: 'ru-RU' },
  ar: { label: 'ع', nativeName: 'العربية', englishName: 'Arabic', locale: 'ar-u-nu-latn' },
};

/** Languages written right-to-left (the page gets dir="rtl"). */
export const RTL_LANGUAGES: readonly Language[] = ['ar'];

export function isRtl(lang: Language): boolean {
  return RTL_LANGUAGES.includes(lang);
}

/** Languages written in CJK scripts (certificate PDF needs a CJK font). */
export const CJK_LANGUAGES: readonly Language[] = ['zh', 'ja', 'ko'];

const DICTIONARIES: Record<ExtraLanguage, Record<string, string>> = { pt, tr: trDict, zh, ja, ko, ru, ar };

export function isLanguage(value: unknown): value is Language {
  return typeof value === 'string' && (LANGUAGES as readonly string[]).includes(value);
}

export function normalizeLanguage(value: unknown): Language {
  return isLanguage(value) ? value : DEFAULT_LANGUAGE;
}

export function localeFor(lang: Language): string {
  return LANGUAGE_META[lang]?.locale ?? 'en-US';
}

/**
 * Text authored for every language. `en` is required; `es` is required in
 * existing data; the other languages are optional and fall back to English.
 */
export type LocalizedText = { en: string; es: string } & Partial<Record<ExtraLanguage, string>>;

/** Translate a plain English source string into `lang` via the locale files. */
export function trEn(english: string, lang: Language): string {
  if (lang === 'en' || lang === 'es' || !english) return english;
  return DICTIONARIES[lang]?.[english] || english;
}

/**
 * Resolve a localized field for `lang`:
 *   1. the field's own value for that language (DB content, inline objects);
 *   2. for the added languages, the locale file entry for the English text;
 *   3. English.
 * Plain strings are treated as English source text.
 */
export function tr(
  field: Partial<Record<Language, string>> | string | null | undefined,
  lang: Language
): string {
  if (field == null) return '';
  if (typeof field === 'string') return trEn(field, lang);
  const own = field[lang];
  if (typeof own === 'string' && own.trim() !== '') return own;
  const en = field.en ?? '';
  if (lang === 'es') return field.es || en;
  return trEn(en, lang);
}

/**
 * Per-language dictionaries authored as { en: {...}, es: {...} }: return the
 * dictionary for `lang`, building the added languages from the English one
 * through the locale files (nested objects and arrays included).
 */
export function localizeDict<T>(dicts: { en: T } & Partial<Record<Language, T>>, lang: Language): T {
  const own = dicts[lang];
  if (own) return own;
  return deepTranslate(dicts.en, lang);
}

function deepTranslate<T>(value: T, lang: Language): T {
  if (typeof value === 'string') return trEn(value, lang) as unknown as T;
  if (Array.isArray(value)) return value.map((v) => deepTranslate(v, lang)) as unknown as T;
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) out[k] = deepTranslate(v, lang);
    return out as T;
  }
  return value;
}

/** Simple {placeholder} interpolation for translated templates. */
export function fill(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));
}

/**
 * Merge an edited localized value (the admin panel edits en/es only) into the
 * stored one, so translations in the other languages are not wiped out.
 */
export function mergeLocalized<T extends Record<string, unknown>>(
  stored: unknown,
  edited: T
): T {
  if (!stored || typeof stored !== 'object' || Array.isArray(stored)) return edited;
  return { ...(stored as Record<string, unknown>), ...edited } as T;
}
