// src/lib/i18n/language.ts
// Server-side language helpers (reads the user_language cookie).
// ESTE ARQUIVO É SERVER-SIDE ONLY

import { cookies } from 'next/headers';
import type { Language } from '@/lib/types/database';
import {
  isLanguage,
  normalizeLanguage,
  tr,
  LANGUAGE_META,
  type LocalizedText,
} from './core';

/**
 * Get current language from cookie (server-side ONLY)
 * Use this in Server Components
 */
export async function getCurrentLanguage(): Promise<Language> {
  const cookieStore = await cookies();
  return normalizeLanguage(cookieStore.get('user_language')?.value);
}

/**
 * Translate a localized object to the current language
 * (falls back to English when a translation is missing)
 */
export function t(
  translations: Partial<LocalizedText> | null | undefined,
  language: Language
): string {
  return tr(translations, language);
}

/**
 * Translate a field from database JSONB
 */
export function translateField<T>(
  field: ({ en: T } & Partial<Record<Language, T>>) | null | undefined,
  language: Language
): T | null {
  if (!field) return null;
  if (typeof field.en === 'string') return tr(field as unknown as LocalizedText, language) as unknown as T;
  return field[language] || field.en;
}

export function getLanguageName(language: Language): string {
  return LANGUAGE_META[language]?.nativeName ?? 'English';
}

export function isValidLanguage(value: unknown): value is Language {
  return isLanguage(value);
}
