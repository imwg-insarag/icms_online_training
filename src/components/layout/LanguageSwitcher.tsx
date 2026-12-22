// src/components/layout/LanguageSwitcher.tsx
'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, useTransition } from 'react';
import { createBrowserClient } from '@supabase/ssr';
import { LANGUAGES, LANGUAGE_META, type Language } from '@/lib/i18n/core';

interface LanguageSwitcherProps {
  currentLanguage: Language;
  userId?: string;
  variant?: 'light' | 'dark';
  /** Called instead of a router refresh (e.g. client-only pages). */
  onSelect?: (lang: Language) => void;
  /** Which edge the dropdown aligns to (use 'left' inside the mobile menu). */
  align?: 'left' | 'right';
}

export default function LanguageSwitcher({
  currentLanguage,
  userId,
  variant = 'dark',
  onSelect,
  align = 'right',
}: LanguageSwitcherProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [language, setLanguage] = useState<Language>(currentLanguage);
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => setLanguage(currentLanguage), [currentLanguage]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  async function handleLanguageChange(newLang: Language) {
    setOpen(false);
    if (newLang === language || isPending) return;

    setLanguage(newLang);
    document.cookie = `user_language=${newLang}; path=/; max-age=31536000; SameSite=Lax`;

    if (userId) {
      try {
        const supabase = createBrowserClient(
          process.env.NEXT_PUBLIC_SUPABASE_URL!,
          process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
        );
        await supabase.from('profiles').update({ preferred_language: newLang }).eq('id', userId);
      } catch (err) {
        console.error('Failed to update language preference:', err);
      }
    }

    if (onSelect) {
      onSelect(newLang);
      return;
    }
    startTransition(() => {
      router.refresh();
    });
  }

  const buttonClass =
    variant === 'light'
      ? 'border-white/40 bg-white/15 text-white hover:bg-white/25'
      : 'border-[#0B4A7C]/40 bg-[#0B4A7C]/10 text-[#0B4A7C] hover:bg-[#0B4A7C]/15';

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Language: ${LANGUAGE_META[language].nativeName}`}
        className={`flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-semibold shadow-sm transition ${buttonClass} ${
          isPending ? 'pointer-events-none opacity-60' : ''
        }`}
      >
        <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={1.8}>
          <circle cx="12" cy="12" r="9" />
          <path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" />
        </svg>
        {LANGUAGE_META[language].label}
        <svg aria-hidden="true" viewBox="0 0 20 20" className="h-3 w-3" fill="currentColor">
          <path d="M5.5 7.5 10 12l4.5-4.5" stroke="currentColor" strokeWidth={1.5} fill="none" />
        </svg>
      </button>

      {open && (
        <ul
          role="listbox"
          aria-label="Language"
          className={`absolute ${align === 'left' ? 'left-0' : 'right-0'} z-50 mt-2 w-48 overflow-hidden rounded-lg border border-gray-200 bg-white py-1 text-sm shadow-xl`}
        >
          {LANGUAGES.map((lang) => {
            const active = lang === language;
            return (
              <li key={lang} role="option" aria-selected={active} lang={lang}>
                <button
                  type="button"
                  onClick={() => handleLanguageChange(lang)}
                  className={`flex w-full items-center justify-between px-3 py-2 text-left transition ${
                    active ? 'bg-[#0B4A7C]/10 font-semibold text-[#0B4A7C]' : 'text-gray-700 hover:bg-gray-50'
                  }`}
                >
                  <span>{LANGUAGE_META[lang].nativeName}</span>
                  {active && <span aria-hidden="true">✓</span>}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
