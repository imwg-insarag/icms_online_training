// src/components/admin/TranslationsClient.tsx
'use client'

import { useState } from 'react'
import { LANGUAGES, LANGUAGE_META, type Language } from '@/lib/i18n/core'

type Result = { applied: number; rowsUpdated: number; errors: { key: string; message: string }[] }

const TARGETS = LANGUAGES.filter((l) => l !== 'en') as Exclude<Language, 'en'>[]

export default function TranslationsClient({ courseSlugs }: { courseSlugs: string[] }) {
  const [course, setCourse] = useState(courseSlugs[0] ?? '')
  const [lang, setLang] = useState<Exclude<Language, 'en'>>('pt')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [result, setResult] = useState<Result | null>(null)

  async function download() {
    setBusy(true); setMessage(null); setResult(null)
    try {
      const res = await fetch(`/api/admin/translations?course=${encodeURIComponent(course)}&lang=${lang}`)
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || res.statusText)
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = `${course}-${lang}.json`
      a.click()
      URL.revokeObjectURL(a.href)
      setMessage(`${data.total} texts exported — ${data.missing} still without ${LANGUAGE_META[lang].englishName}.`)
    } catch (e: any) {
      setMessage(`Export failed: ${e.message}`)
    } finally {
      setBusy(false)
    }
  }

  async function upload(file: File) {
    setBusy(true); setMessage(null); setResult(null)
    try {
      const parsed = JSON.parse(await file.text())
      // Accepts the exported file with a filled-in "current" (or "value") per entry.
      const entries = (parsed.entries ?? [])
        .map((e: any) => ({ key: e.key, value: e.value ?? e.current }))
        .filter((e: any) => e.value !== undefined && e.value !== '')
      const fileLang = parsed.lang ?? lang
      if (fileLang !== lang) throw new Error(`File is for "${fileLang}", but "${lang}" is selected`)
      const res = await fetch('/api/admin/translations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ course: parsed.course ?? course, lang, entries }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || res.statusText)
      setResult(data)
    } catch (e: any) {
      setMessage(`Import failed: ${e.message}`)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto max-w-3xl px-6 py-10">
      <h1 className="text-2xl font-bold text-[#0B4A7C]">Course translations</h1>
      <p className="mt-2 text-sm text-gray-600">
        Export every text of a course (course page, module titles, slides, module quizzes and final exam) with its
        English source, translate the <code>current</code> field of each entry, and import the file back. Only the
        selected language is written; English and the other languages are never changed. Anything left empty keeps
        falling back to English for learners.
      </p>

      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <label className="text-sm font-semibold text-gray-700">
          Course
          <select className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2" value={course} onChange={(e) => setCourse(e.target.value)}>
            {courseSlugs.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </label>
        <label className="text-sm font-semibold text-gray-700">
          Language
          <select className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2" value={lang} onChange={(e) => setLang(e.target.value as typeof lang)}>
            {TARGETS.map((l) => <option key={l} value={l}>{LANGUAGE_META[l].englishName} — {LANGUAGE_META[l].nativeName}</option>)}
          </select>
        </label>
      </div>

      <div className="mt-6 flex flex-wrap gap-3">
        <button type="button" disabled={busy || !course} onClick={download}
          className="rounded-md bg-[#0B4A7C] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
          Download texts (JSON)
        </button>
        <label className={`cursor-pointer rounded-md border border-[#0B4A7C] px-4 py-2 text-sm font-semibold text-[#0B4A7C] ${busy ? 'pointer-events-none opacity-50' : ''}`}>
          Import translated file
          <input type="file" accept="application/json" className="hidden"
            onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); e.target.value = '' }} />
        </label>
      </div>

      {message && <p className="mt-4 text-sm text-gray-700">{message}</p>}
      {result && (
        <div className="mt-4 rounded-md border border-gray-200 bg-gray-50 p-4 text-sm">
          <p><strong>{result.applied}</strong> texts written in <strong>{result.rowsUpdated}</strong> records.</p>
          {result.errors.length > 0 && (
            <ul className="mt-2 list-disc pl-5 text-red-700">
              {result.errors.slice(0, 50).map((e, i) => <li key={i}><code>{e.key}</code>: {e.message}</li>)}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}
