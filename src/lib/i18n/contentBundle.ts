// src/lib/i18n/contentBundle.ts
// Collects every localized text of a course (course, modules, slides, module
// quizzes, final exam) into a flat list that can be exported, translated and
// imported back. A "localized text" is any JSON object inside a row whose `en`
// value is a string or an array of strings — the same shape the whole app
// already uses — so new slide block types are picked up automatically.

import type { Language } from './core';

export type LocalizedValue = string | string[];

export interface BundleEntry {
  /** table|rowId|column|json.path — stable address of one localized text */
  key: string;
  en: LocalizedValue;
  es?: LocalizedValue;
  /** value already stored for the requested language, if any */
  current?: LocalizedValue;
}

export const CONTENT_TABLES = [
  'courses',
  'course_modules',
  'module_slides',
  'module_quiz_questions',
  'final_exam_questions',
] as const;
export type ContentTable = (typeof CONTENT_TABLES)[number];

// Columns that hold user/progress data or settings, never course text.
const SKIP_COLUMNS = new Set(['id', 'course_id', 'module_id', 'created_at', 'updated_at', 'correct_answer']);

type Path = (string | number)[];

function isLocalizedLeaf(v: unknown): v is Record<string, LocalizedValue> {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return false;
  const en = (v as Record<string, unknown>).en;
  return typeof en === 'string' || (Array.isArray(en) && en.every((x) => typeof x === 'string'));
}

function walk(value: unknown, path: Path, out: (path: Path, leaf: Record<string, LocalizedValue>) => void) {
  if (isLocalizedLeaf(value)) {
    out(path, value);
    return;
  }
  if (Array.isArray(value)) value.forEach((v, i) => walk(v, [...path, i], out));
  else if (value && typeof value === 'object')
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) walk(v, [...path, k], out);
}

function hasText(v: LocalizedValue | undefined): boolean {
  return Array.isArray(v) ? v.some((x) => x.trim() !== '') : typeof v === 'string' && v.trim() !== '';
}

export function collectEntries(table: ContentTable, row: Record<string, unknown>, lang: Language): BundleEntry[] {
  const entries: BundleEntry[] = [];
  const id = String(row.id);
  for (const [column, value] of Object.entries(row)) {
    if (SKIP_COLUMNS.has(column)) continue;
    let parsed = value;
    if (typeof value === 'string' && value.startsWith('{')) {
      try {
        parsed = JSON.parse(value);
      } catch {
        continue;
      }
    }
    if (!parsed || typeof parsed !== 'object') continue;
    walk(parsed, [], (path, leaf) => {
      if (!hasText(leaf.en)) return;
      entries.push({
        key: [table, id, column, JSON.stringify(path)].join('|'),
        en: leaf.en,
        es: leaf.es,
        current: leaf[lang],
      });
    });
  }
  return entries;
}

export function parseKey(key: string): { table: ContentTable; id: string; column: string; path: Path } | null {
  const parts = key.split('|');
  if (parts.length !== 4) return null;
  const [table, id, column, rawPath] = parts;
  if (!(CONTENT_TABLES as readonly string[]).includes(table) || SKIP_COLUMNS.has(column)) return null;
  try {
    const path = JSON.parse(rawPath);
    if (!Array.isArray(path)) return null;
    return { table: table as ContentTable, id, column, path };
  } catch {
    return null;
  }
}

/** Sets `lang` on the localized object found at `path` inside `root`. */
export function setAtPath(root: unknown, path: Path, lang: Language, value: LocalizedValue): boolean {
  let node: unknown = root;
  for (const seg of path) {
    if (!node || typeof node !== 'object') return false;
    node = (node as Record<string | number, unknown>)[seg as never];
  }
  if (!isLocalizedLeaf(node)) return false;
  (node as Record<string, LocalizedValue>)[lang] = value;
  return true;
}
