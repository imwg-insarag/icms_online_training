// src/app/api/admin/translations/route.ts
// Admin-only export/import of course-content translations.
//
//   GET  ?course=<slug>&lang=<pt|tr|zh|ja|ko|ru|ar|es>
//        → every localized text of the course with its English (and Spanish)
//          source and the value currently stored for <lang>.
//   POST { course, lang, entries: [{ key, value }] }
//        → writes <lang> for each entry, leaving every other language intact.
//
// English is never written through this route: it is the source text.

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { isLanguage, type Language } from '@/lib/i18n/core'
import {
  CONTENT_TABLES,
  collectEntries,
  parseKey,
  setAtPath,
  type BundleEntry,
  type ContentTable,
  type LocalizedValue,
} from '@/lib/i18n/contentBundle'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

type Supabase = ReturnType<typeof createClient>

async function requireAdmin(supabase: Supabase) {
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null
  const { data } = await supabase.from('profiles').select('user_role').eq('id', user.id).single()
  return (data as { user_role: string | null } | null)?.user_role === 'admin' ? user : null
}

function targetLanguage(value: unknown): Language | null {
  return isLanguage(value) && value !== 'en' ? value : null
}

async function loadCourseRows(supabase: Supabase, slug: string) {
  const courseRes = (await supabase.from('courses').select('*').eq('slug', slug).single()) as {
    data: Record<string, unknown> | null
    error: unknown
  }
  if (courseRes.error || !courseRes.data) return null
  const course = courseRes.data
  const courseId = String(course.id)

  const modulesRes = await supabase
    .from('course_modules').select('*').eq('course_id', courseId).order('module_number')
  const modules = (modulesRes.data ?? []) as Record<string, unknown>[]
  const moduleIds = modules.map((m) => String(m.id))

  const [slidesRes, quizRes, examRes] = await Promise.all([
    moduleIds.length
      ? supabase.from('module_slides').select('*').in('module_id', moduleIds).order('slide_number')
      : Promise.resolve({ data: [] as unknown[], error: null }),
    moduleIds.length
      ? supabase.from('module_quiz_questions').select('*').in('module_id', moduleIds)
      : Promise.resolve({ data: [] as unknown[], error: null }),
    supabase.from('final_exam_questions').select('*').eq('course_id', courseId),
  ])

  const rows: Record<ContentTable, Record<string, unknown>[]> = {
    courses: [course],
    course_modules: modules,
    module_slides: (slidesRes.data ?? []) as Record<string, unknown>[],
    module_quiz_questions: (quizRes.data ?? []) as Record<string, unknown>[],
    final_exam_questions: (examRes.data ?? []) as Record<string, unknown>[],
  }
  return { courseId, moduleIds: new Set(moduleIds), rows }
}

export async function GET(req: NextRequest) {
  const supabase = createClient()
  if (!(await requireAdmin(supabase))) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const slug = req.nextUrl.searchParams.get('course')
  const lang = targetLanguage(req.nextUrl.searchParams.get('lang'))
  if (!slug || !lang) return NextResponse.json({ error: 'Missing course or lang' }, { status: 400 })

  const loaded = await loadCourseRows(supabase, slug)
  if (!loaded) return NextResponse.json({ error: 'Course not found' }, { status: 404 })

  const entries: BundleEntry[] = []
  for (const table of CONTENT_TABLES) {
    for (const row of loaded.rows[table]) entries.push(...collectEntries(table, row, lang))
  }

  return NextResponse.json({
    course: slug,
    lang,
    exported_at: new Date().toISOString(),
    total: entries.length,
    missing: entries.filter((e) => e.current === undefined || e.current === '').length,
    entries,
  })
}

export async function POST(req: NextRequest) {
  const supabase = createClient()
  if (!(await requireAdmin(supabase))) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const body = (await req.json().catch(() => null)) as {
    course?: string
    lang?: string
    entries?: { key: string; value: LocalizedValue }[]
  } | null

  const lang = targetLanguage(body?.lang)
  if (!body?.course || !lang || !Array.isArray(body.entries)) {
    return NextResponse.json({ error: 'Expected { course, lang, entries[] }' }, { status: 400 })
  }

  const loaded = await loadCourseRows(supabase, body.course)
  if (!loaded) return NextResponse.json({ error: 'Course not found' }, { status: 404 })

  // Index the course's own rows so a key can only touch this course's content.
  const rowIndex = new Map<string, Record<string, unknown>>()
  for (const table of CONTENT_TABLES) {
    for (const row of loaded.rows[table]) rowIndex.set(`${table}|${row.id}`, row)
  }

  const dirty = new Map<string, { table: ContentTable; id: string; columns: Record<string, unknown> }>()
  const errors: { key: string; message: string }[] = []
  let applied = 0

  for (const entry of body.entries) {
    const parsed = typeof entry?.key === 'string' ? parseKey(entry.key) : null
    const valueOk =
      typeof entry?.value === 'string' ||
      (Array.isArray(entry?.value) && entry.value.every((x) => typeof x === 'string'))
    if (!parsed || !valueOk) {
      errors.push({ key: String(entry?.key), message: 'Invalid key or value' })
      continue
    }
    const rowKey = `${parsed.table}|${parsed.id}`
    const row = rowIndex.get(rowKey)
    if (!row) {
      errors.push({ key: entry.key, message: 'Row is not part of this course' })
      continue
    }
    const pending = dirty.get(rowKey) ?? { table: parsed.table, id: parsed.id, columns: {} }
    if (!(parsed.column in pending.columns)) {
      const raw = row[parsed.column]
      let copy: unknown
      try {
        copy = typeof raw === 'string' ? JSON.parse(raw) : structuredClone(raw)
      } catch {
        errors.push({ key: entry.key, message: 'Column is not JSON' })
        continue
      }
      pending.columns[parsed.column] = copy
    }
    if (!setAtPath(pending.columns[parsed.column], parsed.path, lang, entry.value)) {
      errors.push({ key: entry.key, message: 'Path not found (content changed since export?)' })
      continue
    }
    dirty.set(rowKey, pending)
    applied++
  }

  let rowsUpdated = 0
  for (const { table, id, columns } of dirty.values()) {
    const res = await supabase.from(table).update(columns as never).eq('id', id).select('id')
    if (res.error || !res.data?.length) {
      errors.push({
        key: `${table}|${id}`,
        message: res.error?.message ?? 'Update matched no rows (blocked by row-level security?)',
      })
      continue
    }
    rowsUpdated++
  }

  return NextResponse.json({ lang, applied, rowsUpdated, errors })
}
