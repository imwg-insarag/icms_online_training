// src/components/admin/SlideMediaAdmin.tsx
'use client'
import type { Language, LocalizedText } from '@/lib/i18n/core';

import { useState, useRef, useCallback, useEffect, type MouseEvent } from 'react'
import { useContainedImageMarkers } from '@/hooks/useContainedImageMarkers'
import { useImageAspectRatio } from '@/hooks/useImageAspectRatio'

// ─── Types ────────────────────────────────────────────────────────────────────

type Lang = Language;
type LocalizedField = LocalizedText

interface HotspotSpot {
  id: number;
  x: number;
  y: number;
  title: LocalizedField;
  text: LocalizedField;
}

type ContentBlock =
  | { type: 'heading';   level?: number; text: LocalizedField }
  | { type: 'paragraph'; text: LocalizedField }
  | { type: 'image';     url: string; alt?: LocalizedField; caption?: LocalizedField; display?: 'side' | 'below' }
  | { type: 'video';     url_en: string; url_es: string; poster?: string; caption?: LocalizedField }
  | { type: 'audio';     url_en: string; url_es: string; caption?: LocalizedField }
  | { type: 'list';      ordered?: boolean; items: LocalizedField[] }
  | { type: 'callout';   variant: string; title?: LocalizedField; text: LocalizedField }
  | { type: 'hotspot';   image: string; caption?: LocalizedField; spots: HotspotSpot[]; phoneFrame?: boolean }
  | { type: 'hero';      title: LocalizedField; subtitle?: LocalizedField }

interface SlideData {
  id: string
  slide_number: number
  title: LocalizedField
  content: ContentBlock[]
  layout: string
  thumbnail_url: string | null
}

// Defensive filter for corrupted content arrays (e.g. a null/malformed entry
// saved by a bad import) — without this, any `.some(b => b.type === ...)` or
// similar check throws and takes down the whole admin panel for that module.
function sanitizeContent(content: ContentBlock[] | null | undefined): ContentBlock[] {
  if (!Array.isArray(content)) return []
  return content.filter((b): b is ContentBlock => !!b && typeof b === 'object' && typeof (b as { type?: unknown }).type === 'string')
}

interface ModuleData {
  id: string
  module_number: number
  title: LocalizedField
  total_slides: number
  module_slides: SlideData[]
}

interface CourseData {
  id: string
  slug: string
  title: LocalizedField
  description: LocalizedField
  learning_outcomes: LocalizedField
  course_modules: ModuleData[]
}

interface Props {
  courses:   CourseData[]
  adminName: string
}

function loc(f: LocalizedField | string | null | undefined): string {
  if (!f) return ''
  if (typeof f === 'string') return f
  return f.en || ''
}

const MEDIA_TYPES = ['image', 'video', 'audio'] as const
type MediaType = typeof MEDIA_TYPES[number]

const MEDIA_CONFIG: Record<MediaType, { label: string; accept: string; hint: string }> = {
  image: { label: 'Image', accept: 'image/jpeg,image/png,image/gif,image/webp,image/svg+xml', hint: 'JPG, PNG, GIF, WebP — max 10 MB' },
  video: { label: 'Video', accept: 'video/mp4,video/webm,video/ogg', hint: 'MP4, WebM, OGG — max 500 MB' },
  audio: { label: 'Audio', accept: 'audio/mpeg,audio/wav,audio/ogg,audio/aac,audio/m4a', hint: 'MP3, WAV, OGG, AAC — max 50 MB' },
}

type EditorTab = 'content' | 'media'

// ─── SVG Icons ────────────────────────────────────────────────────────────────

const Icons = {
  course: (
    <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
    </svg>
  ),
  module: (
    <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
    </svg>
  ),
  slide: (
    <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
    </svg>
  ),
  text: (
    <svg className="h-3 w-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 10h16M4 14h10" />
    </svg>
  ),
  image: (
    <svg className="h-3 w-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
    </svg>
  ),
  video: (
    <svg className="h-3 w-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.723v6.554a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
    </svg>
  ),
  audio: (
    <svg className="h-3 w-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zm12-3c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zM9 10l12-3" />
    </svg>
  ),
  content: (
    <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
    </svg>
  ),
  media: (
    <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
    </svg>
  ),
  upload: (
    <svg className="h-8 w-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
    </svg>
  ),
  trash: (
    <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
    </svg>
  ),
  chevronUp: (
    <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 15l7-7 7 7" />
    </svg>
  ),
  chevronDown: (
    <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
    </svg>
  ),
  plus: (
    <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
    </svg>
  ),
  check: (
    <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
    </svg>
  ),
  info: (
    <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
    </svg>
  ),
  warning: (
    <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
    </svg>
  ),
  tip: (
    <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
    </svg>
  ),
  flag_en: (
    <span className="inline-flex items-center gap-1 text-xs font-semibold tracking-wide text-slate-500">
      <span className="h-3 w-4 rounded-sm bg-blue-700 inline-block" />EN
    </span>
  ),
  flag_es: (
    <span className="inline-flex items-center gap-1 text-xs font-semibold tracking-wide text-slate-500">
      <span className="h-3 w-4 rounded-sm bg-red-600 inline-block" />ES
    </span>
  ),
}

// ─── Main Component ───────────────────────────────────────────────────────────

export default function SlideMediaAdmin({ courses, adminName }: Props) {
  const [selectedCourse,  setSelectedCourse ] = useState<CourseData | null>(null)
  const [selectedModule,  setSelectedModule ] = useState<ModuleData | null>(null)
  const [selectedSlide,   setSelectedSlide  ] = useState<SlideData  | null>(null)
  const [activeMediaType, setActiveMediaType] = useState<MediaType>('image')
  const [activeTab,       setActiveTab      ] = useState<EditorTab>('content')
  const [creatingSlide,   setCreatingSlide  ] = useState(false)
  const [createError,     setCreateError    ] = useState<string | null>(null)
  const [editingModTitle, setEditingModTitle] = useState(false)
  const [modTitleEn,      setModTitleEn     ] = useState('')
  const [modTitleEs,      setModTitleEs     ] = useState('')
  const [savingModTitle,  setSavingModTitle ] = useState(false)
  const [modTitleError,   setModTitleError  ] = useState<string | null>(null)
  const [reorderingId,    setReorderingId   ] = useState<string | null>(null)
  const [reorderError,    setReorderError   ] = useState<string | null>(null)
  const [importOpen,      setImportOpen     ] = useState(false)
  const [importText,      setImportText     ] = useState('')
  const [importReplace,   setImportReplace  ] = useState(false)
  const [importing,       setImporting      ] = useState(false)
  const [importError,     setImportError    ] = useState<string | null>(null)
  const [quizImportOpen,  setQuizImportOpen ] = useState(false)
  const [quizImportText,  setQuizImportText ] = useState('')
  const [quizImporting,   setQuizImporting  ] = useState(false)
  const [quizImportError, setQuizImportError] = useState<string | null>(null)
  const [quizImportMsg,   setQuizImportMsg  ] = useState<string | null>(null)
  const [examImportOpen,  setExamImportOpen ] = useState(false)
  const [examImportText,  setExamImportText ] = useState('')
  const [examImporting,   setExamImporting  ] = useState(false)
  const [examImportError, setExamImportError] = useState<string | null>(null)
  const [examImportMsg,   setExamImportMsg  ] = useState<string | null>(null)
  const [editingCourseDetails, setEditingCourseDetails] = useState(false)
  const [courseDescEn,     setCourseDescEn    ] = useState('')
  const [courseDescEs,     setCourseDescEs    ] = useState('')
  const [courseOutcomesEn, setCourseOutcomesEn] = useState('')
  const [courseOutcomesEs, setCourseOutcomesEs] = useState('')
  const [savingCourseDetails, setSavingCourseDetails] = useState(false)
  const [courseDetailsError, setCourseDetailsError  ] = useState<string | null>(null)

  function pickCourse(course: CourseData) {
    setSelectedCourse(course); setSelectedModule(null); setSelectedSlide(null)
    setEditingCourseDetails(false); setCourseDetailsError(null)
  }
  function pickModule(mod: ModuleData) {
    setSelectedModule(mod); setSelectedSlide(null); setCreateError(null)
    setEditingModTitle(false); setModTitleError(null)
  }

  function openModuleTitleEditor() {
    if (!selectedModule) return
    setModTitleEn(selectedModule.title?.en || '')
    setModTitleEs(selectedModule.title?.es || '')
    setModTitleError(null)
    setEditingModTitle(true)
  }

  async function handleSaveModuleTitle() {
    if (!selectedModule) return
    setSavingModTitle(true); setModTitleError(null)
    try {
      const res = await fetch(`/api/admin/modules/${selectedModule.id}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: { en: modTitleEn, es: modTitleEs } }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to save module title')

      const newTitle = data.title as LocalizedField
      setSelectedModule(prev => prev ? { ...prev, title: newTitle } : prev)
      setSelectedCourse(prev => !prev ? prev : {
        ...prev,
        course_modules: prev.course_modules.map(m => m.id === selectedModule.id ? { ...m, title: newTitle } : m),
      })
      setEditingModTitle(false)
    } catch (err: any) {
      setModTitleError(err.message)
    } finally {
      setSavingModTitle(false)
    }
  }

  function openCourseDetailsEditor() {
    if (!selectedCourse) return
    setCourseDescEn(selectedCourse.description?.en || '')
    setCourseDescEs(selectedCourse.description?.es || '')
    setCourseOutcomesEn(selectedCourse.learning_outcomes?.en || '')
    setCourseOutcomesEs(selectedCourse.learning_outcomes?.es || '')
    setCourseDetailsError(null)
    setEditingCourseDetails(true)
  }

  async function handleSaveCourseDetails() {
    if (!selectedCourse) return
    setSavingCourseDetails(true); setCourseDetailsError(null)
    try {
      const res = await fetch(`/api/admin/courses/${selectedCourse.id}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          description: { en: courseDescEn, es: courseDescEs },
          learning_outcomes: { en: courseOutcomesEn, es: courseOutcomesEs },
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to save course details')

      const newDescription = data.description as LocalizedField
      const newOutcomes = data.learning_outcomes as LocalizedField
      setSelectedCourse(prev => prev ? { ...prev, description: newDescription, learning_outcomes: newOutcomes } : prev)
      setEditingCourseDetails(false)
    } catch (err: any) {
      setCourseDetailsError(err.message)
    } finally {
      setSavingCourseDetails(false)
    }
  }

  function onSlideContentUpdated(slideId: string, newContent: ContentBlock[]) {
    setSelectedSlide(prev => prev?.id === slideId ? { ...prev, content: newContent } : prev)
    // The sidebar slide list (and re-picking a slide from it) reads from
    // selectedModule.module_slides, not selectedCourse — leaving this out
    // meant a save looked successful (selectedSlide updated in place) but
    // clicking to another slide and back re-selected the stale copy still
    // sitting in selectedModule, making a real, persisted save look like it
    // had silently reverted. Mirrors what onSlideTitleUpdated already does.
    setSelectedModule(prev => prev
      ? { ...prev, module_slides: prev.module_slides.map(s => s.id === slideId ? { ...s, content: newContent } : s) }
      : prev
    )
    setSelectedCourse(prev => !prev ? prev : {
      ...prev,
      course_modules: prev.course_modules.map(m => ({
        ...m,
        module_slides: m.module_slides.map(s => s.id === slideId ? { ...s, content: newContent } : s),
      })),
    })
  }

  function onSlideTitleUpdated(slideId: string, title: LocalizedField) {
    setSelectedSlide(prev => prev?.id === slideId ? { ...prev, title } : prev)
    setSelectedModule(prev => prev
      ? { ...prev, module_slides: prev.module_slides.map(s => s.id === slideId ? { ...s, title } : s) }
      : prev
    )
    setSelectedCourse(prev => !prev ? prev : {
      ...prev,
      course_modules: prev.course_modules.map(m => ({
        ...m,
        module_slides: m.module_slides.map(s => s.id === slideId ? { ...s, title } : s),
      })),
    })
  }

  // Moves a slide up/down by swapping its slide_number with its current
  // neighbor in the (already position-sorted) list — never by arithmetic on
  // slide_number itself, since a module can have gaps in that sequence
  // (e.g. after a slide was deleted) where neighboring numbers aren't
  // actually adjacent.
  async function handleReorderSlide(slide: SlideData, direction: 'up' | 'down') {
    if (!selectedModule) return
    const list = selectedModule.module_slides
    const index = list.findIndex(s => s.id === slide.id)
    const swapIndex = direction === 'up' ? index - 1 : index + 1
    if (index === -1 || swapIndex < 0 || swapIndex >= list.length) return
    const neighbor = list[swapIndex]

    setReorderingId(slide.id); setReorderError(null)
    try {
      const res = await fetch(`/api/admin/slides/${slide.id}/reorder`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ swapWithSlideId: neighbor.id }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to reorder slide')

      const updated: { id: string; slide_number: number }[] = data.slides
      const applyReorder = (slides: SlideData[]) =>
        slides
          .map(s => {
            const match = updated.find(u => u.id === s.id)
            return match ? { ...s, slide_number: match.slide_number } : s
          })
          .sort((a, b) => a.slide_number - b.slide_number)

      setSelectedModule(prev => prev ? { ...prev, module_slides: applyReorder(prev.module_slides) } : prev)
      setSelectedCourse(prev => !prev ? prev : {
        ...prev,
        course_modules: prev.course_modules.map(m => m.id === selectedModule.id
          ? { ...m, module_slides: applyReorder(m.module_slides) }
          : m
        ),
      })
    } catch (err: any) {
      setReorderError(err.message)
    } finally {
      setReorderingId(null)
    }
  }

  function onSlideDeleted(slideId: string) {
    setSelectedSlide(prev => prev?.id === slideId ? null : prev)
    setSelectedModule(prev => prev
      ? { ...prev, module_slides: prev.module_slides.filter(s => s.id !== slideId) }
      : prev
    )
    setSelectedCourse(prev => !prev ? prev : {
      ...prev,
      course_modules: prev.course_modules.map(m => ({
        ...m,
        module_slides: m.module_slides.filter(s => s.id !== slideId),
      })),
    })
  }

  async function handleCreateSlide() {
    if (!selectedModule) return
    setCreatingSlide(true); setCreateError(null)
    try {
      const res  = await fetch('/api/admin/slides/create', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ moduleId: selectedModule.id }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to create slide')

      const newSlide = data as SlideData
      setSelectedModule(prev => prev ? { ...prev, module_slides: [...prev.module_slides, newSlide] } : prev)
      setSelectedCourse(prev => !prev ? prev : {
        ...prev,
        course_modules: prev.course_modules.map(m => m.id === selectedModule.id
          ? { ...m, module_slides: [...m.module_slides, newSlide] }
          : m
        ),
      })
      setSelectedSlide(newSlide)
      setActiveTab('content')
    } catch (err: any) {
      setCreateError(err.message)
    } finally {
      setCreatingSlide(false)
    }
  }

  async function handleBulkImport() {
    if (!selectedModule) return
    let slides: any
    try {
      slides = JSON.parse(importText)
    } catch {
      setImportError('Invalid JSON — could not parse.')
      return
    }
    if (!Array.isArray(slides) || slides.length === 0) {
      setImportError('Expected a non-empty JSON array of slides.')
      return
    }

    setImporting(true); setImportError(null)
    try {
      const res  = await fetch('/api/admin/slides/bulk-import', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          moduleId: selectedModule.id,
          slides,
          mode: importReplace ? 'replace' : 'append',
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to import slides')

      const newSlides = data.slides as SlideData[]
      // 'replace' means the server already deleted every prior slide in this
      // module before inserting these — mirror that here instead of
      // appending, or the sidebar would still show the slides that were
      // just wiped out server-side.
      const nextSlidesForModule = importReplace ? newSlides : [...selectedModule.module_slides, ...newSlides]
      setSelectedModule(prev => prev ? { ...prev, module_slides: nextSlidesForModule } : prev)
      setSelectedCourse(prev => !prev ? prev : {
        ...prev,
        course_modules: prev.course_modules.map(m => m.id === selectedModule.id
          ? { ...m, module_slides: nextSlidesForModule }
          : m
        ),
      })
      setImportOpen(false); setImportText(''); setImportReplace(false)
      if (newSlides[0]) { setSelectedSlide(newSlides[0]); setActiveTab('content') }
    } catch (err: any) {
      setImportError(err.message)
    } finally {
      setImporting(false)
    }
  }

  async function handleQuizBulkImport() {
    if (!selectedModule) return
    let questions: any
    try {
      questions = JSON.parse(quizImportText)
    } catch {
      setQuizImportError('Invalid JSON — could not parse.')
      return
    }
    if (!Array.isArray(questions) || questions.length === 0) {
      setQuizImportError('Expected a non-empty JSON array of questions.')
      return
    }

    setQuizImporting(true); setQuizImportError(null)
    try {
      const res  = await fetch('/api/admin/quiz/bulk-import', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ moduleId: selectedModule.id, questions }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to import quiz questions')

      setQuizImportOpen(false); setQuizImportText('')
      setQuizImportMsg(`${data.questions.length} question(s) imported for ${loc(selectedModule.title)}.`)
    } catch (err: any) {
      setQuizImportError(err.message)
    } finally {
      setQuizImporting(false)
    }
  }

  async function handleExamBulkImport() {
    if (!selectedCourse) return
    let questions: any
    try {
      questions = JSON.parse(examImportText)
    } catch {
      setExamImportError('Invalid JSON — could not parse.')
      return
    }
    if (!Array.isArray(questions) || questions.length === 0) {
      setExamImportError('Expected a non-empty JSON array of questions.')
      return
    }

    setExamImporting(true); setExamImportError(null)
    try {
      const res  = await fetch('/api/admin/final-exam/bulk-import', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ courseId: selectedCourse.id, questions }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to import final exam questions')

      setExamImportOpen(false); setExamImportText('')
      setExamImportMsg(`${data.questions.length} question(s) imported into the final exam bank.`)
    } catch (err: any) {
      setExamImportError(err.message)
    } finally {
      setExamImporting(false)
    }
  }

  return (
    <div className="flex h-screen flex-col overflow-hidden" style={{ background: '#F0F4F8' }}>

      {/* ── Header ── */}
      <header className="flex items-center justify-between border-b border-slate-200 bg-white px-6 py-0 shadow-sm" style={{ height: 56 }}>
        <div className="flex items-center gap-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-md" style={{ background: '#0B4A7C' }}>
            <svg className="h-4 w-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
            </svg>
          </div>
          <div>
            <h1 className="text-sm font-semibold text-slate-800">Content Manager</h1>
            <p className="text-xs text-slate-400">INSARAG Training Platform</p>
          </div>
        </div>
        <div className="flex items-center gap-4">
          <span className="text-xs text-slate-400">{adminName}</span>
          <a href="/dashboard"
            className="flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-50">
            <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
            </svg>
            Dashboard
          </a>
        </div>
      </header>

      <div className="flex flex-1 overflow-hidden">

        {/* ── Col 1: Course + Module tree ── */}
        <aside className="flex w-64 shrink-0 flex-col overflow-hidden border-r border-slate-200 bg-white">
          <div className="border-b border-slate-100 px-4 py-2.5">
            <p className="text-xs font-semibold uppercase tracking-widest text-slate-400">Library</p>
          </div>
          <div className="flex-1 overflow-y-auto py-2">
            {courses.map(course => (
              <div key={course.id}>
                <button
                  onClick={() => pickCourse(course)}
                  className={`flex w-full items-center gap-2.5 px-4 py-2.5 text-left transition ${
                    selectedCourse?.id === course.id
                      ? 'bg-[#0B4A7C] text-white'
                      : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span className={selectedCourse?.id === course.id ? 'text-blue-200' : 'text-slate-400'}>
                    {Icons.course}
                  </span>
                  <span className="text-xs font-semibold leading-snug">{loc(course.title)}</span>
                </button>

                {selectedCourse?.id === course.id && (
                  <div className="border-b border-slate-100 pb-1">
                    <button
                      onClick={openCourseDetailsEditor}
                      title="Edit course description and learning outcomes"
                      className="mx-4 mt-1.5 flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-500 transition hover:bg-slate-50"
                    >
                      <svg className="h-3 w-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                      </svg>
                      Edit Course Details
                    </button>
                    {/* Read from selectedCourse (reactive), not the static `course` prop —
                        this is what handleCreateSlide/onSlideDeleted actually update. */}
                    {selectedCourse.course_modules.map(mod => (
                      <button key={mod.id} onClick={() => pickModule(mod)}
                        className={`flex w-full items-center gap-2 py-2 pl-9 pr-4 text-left transition ${
                          selectedModule?.id === mod.id
                            ? 'bg-blue-50 text-[#0B4A7C]'
                            : 'text-slate-500 hover:bg-slate-50 hover:text-slate-700'
                        }`}
                      >
                        <span className={selectedModule?.id === mod.id ? 'text-[#0B4A7C]' : 'text-slate-300'}>
                          {Icons.module}
                        </span>
                        <span className="flex-1 text-xs leading-snug">{loc(mod.title)}</span>
                        <span className={`text-[10px] font-medium ${selectedModule?.id === mod.id ? 'text-[#0B4A7C]/60' : 'text-slate-300'}`}>
                          {mod.module_slides.length}
                        </span>
                      </button>
                    ))}
                    <button
                      onClick={() => { setExamImportOpen(true); setExamImportError(null); setExamImportMsg(null) }}
                      title="Import Final Exam (JSON)"
                      className="mx-4 mt-1.5 flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-500 transition hover:bg-slate-50"
                    >
                      <svg className="h-3 w-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                      </svg>
                      Import Final Exam
                    </button>
                    {examImportMsg && (
                      <p className="mx-4 mt-1 text-[10px] text-emerald-600">{examImportMsg}</p>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        </aside>

        {/* ── Col 2: Slide list ── */}
        <aside className="flex w-56 shrink-0 flex-col overflow-hidden border-r border-slate-200 bg-white">
          <div className="border-b border-slate-100 px-4 py-2.5">
            <p className="text-xs font-semibold uppercase tracking-widest text-slate-400">
              {selectedModule ? `M${selectedModule.module_number} — Slides` : 'Slides'}
            </p>
            {selectedModule && !editingModTitle && (
              <div className="mt-1 flex items-start gap-1.5">
                <p className="flex-1 text-[11px] leading-snug text-slate-600">{loc(selectedModule.title)}</p>
                <button
                  onClick={openModuleTitleEditor}
                  title="Rename module"
                  className="shrink-0 rounded p-0.5 text-slate-300 transition hover:bg-slate-100 hover:text-slate-500"
                >
                  <svg className="h-3 w-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                  </svg>
                </button>
              </div>
            )}
            {selectedModule && editingModTitle && (
              <div className="mt-1.5 space-y-1.5">
                <input
                  value={modTitleEn}
                  onChange={e => setModTitleEn(e.target.value)}
                  placeholder="Module title — English"
                  className="w-full rounded border border-slate-200 px-2 py-1 text-[11px] outline-none focus:border-[#0B4A7C]"
                />
                <input
                  value={modTitleEs}
                  onChange={e => setModTitleEs(e.target.value)}
                  placeholder="Título del módulo — Español"
                  className="w-full rounded border border-slate-200 px-2 py-1 text-[11px] outline-none focus:border-[#0B4A7C]"
                />
                {modTitleError && <p className="text-[10px] text-red-600">{modTitleError}</p>}
                <div className="flex justify-end gap-1.5">
                  <button
                    onClick={() => { setEditingModTitle(false); setModTitleError(null) }}
                    className="rounded px-2 py-1 text-[10px] font-semibold text-slate-500 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleSaveModuleTitle}
                    disabled={savingModTitle}
                    className="rounded px-2 py-1 text-[10px] font-bold text-white disabled:opacity-50"
                    style={{ background: '#0B4A7C' }}
                  >
                    {savingModTitle ? 'Saving...' : 'Save'}
                  </button>
                </div>
              </div>
            )}
            {selectedModule && (
              <div className="mt-2 flex gap-1.5">
                <button
                  onClick={handleCreateSlide}
                  disabled={creatingSlide}
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
                >
                  {creatingSlide ? (
                    <svg className="h-3.5 w-3.5 animate-spin" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                    </svg>
                  ) : Icons.plus}
                  New Slide
                </button>
                <button
                  onClick={() => { setImportOpen(true); setImportError(null) }}
                  title="Import Slides (JSON)"
                  className="flex items-center justify-center rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-slate-600 transition hover:bg-slate-50"
                >
                  <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 16.5V9m0 7.5l-3-3m3 3l3-3M4.5 19.5h15a1.5 1.5 0 001.5-1.5V6a1.5 1.5 0 00-1.5-1.5h-15A1.5 1.5 0 003 6v12a1.5 1.5 0 001.5 1.5z" />
                  </svg>
                </button>
                <button
                  onClick={() => { setQuizImportOpen(true); setQuizImportError(null); setQuizImportMsg(null) }}
                  title="Import Quiz Questions (JSON)"
                  className="flex items-center justify-center rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-slate-600 transition hover:bg-slate-50"
                >
                  <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M8.228 9c.549-1.165 2.03-2 3.772-2 2.21 0 4 1.343 4 3 0 1.4-1.278 2.575-3.006 2.907-.542.104-.994.54-.994 1.093m0 3h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                </button>
              </div>
            )}
            {quizImportMsg && (
              <p className="mt-1.5 text-[10px] text-emerald-600">{quizImportMsg}</p>
            )}
            {createError && (
              <p className="mt-1.5 text-[10px] text-red-500">{createError}</p>
            )}
          </div>
          <div className="flex-1 overflow-y-auto py-1">
            {!selectedModule ? (
              <div className="flex flex-col items-center justify-center py-16 text-center">
                <span className="text-slate-200">{Icons.slide}</span>
                <p className="mt-2 text-xs text-slate-300">Select a module</p>
              </div>
            ) : (
              <>
                {reorderError && (
                  <p className="mx-4 mt-1.5 mb-1 text-[10px] text-red-600">{reorderError}</p>
                )}
                {selectedModule.module_slides.map((slide, i) => {
                  const safeContent = sanitizeContent(slide.content)
                  const hasText  = safeContent.some(b => ['heading','paragraph','list','callout'].includes(b.type))
                  const hasImage = safeContent.some(b => b.type === 'image')
                  const hasVideo = safeContent.some(b => b.type === 'video')
                  const hasAudio = safeContent.some(b => b.type === 'audio')
                  const isActive = selectedSlide?.id === slide.id
                  const isFirst = i === 0
                  const isLast = i === selectedModule.module_slides.length - 1
                  const isReordering = reorderingId === slide.id
                  return (
                    <div key={slide.id}
                      className={`group flex w-full items-stretch transition ${
                        isActive ? 'bg-blue-50 border-r-2 border-[#0B4A7C]' : 'hover:bg-slate-50'
                      }`}
                    >
                      <button onClick={() => setSelectedSlide(slide)}
                        className="min-w-0 flex-1 px-4 py-2.5 text-left"
                      >
                        <div className="flex items-center justify-between mb-0.5">
                          <span className={`text-[10px] font-bold tabular-nums ${isActive ? 'text-[#0B4A7C]' : 'text-slate-300'}`}>
                            {String(slide.slide_number).padStart(2, '0')}
                          </span>
                          <div className="flex items-center gap-1">
                            {hasText  && <span className={isActive ? 'text-[#0B4A7C]/50' : 'text-slate-300'}>{Icons.text}</span>}
                            {hasImage && <span className={isActive ? 'text-[#0B4A7C]/50' : 'text-slate-300'}>{Icons.image}</span>}
                            {hasVideo && <span className={isActive ? 'text-[#0B4A7C]/50' : 'text-slate-300'}>{Icons.video}</span>}
                            {hasAudio && <span className={isActive ? 'text-[#0B4A7C]/50' : 'text-slate-300'}>{Icons.audio}</span>}
                          </div>
                        </div>
                        <p className={`text-xs leading-snug line-clamp-2 ${isActive ? 'font-medium text-[#0B4A7C]' : 'text-slate-600'}`}>
                          {loc(slide.title)}
                        </p>
                      </button>
                      <div className="flex shrink-0 flex-col justify-center gap-0.5 pr-1.5">
                        <button
                          onClick={() => handleReorderSlide(slide, 'up')}
                          disabled={isFirst || isReordering}
                          title="Move slide up"
                          className="rounded p-0.5 text-slate-300 transition hover:bg-slate-200 hover:text-slate-600 disabled:pointer-events-none disabled:opacity-20"
                        >
                          {Icons.chevronUp}
                        </button>
                        <button
                          onClick={() => handleReorderSlide(slide, 'down')}
                          disabled={isLast || isReordering}
                          title="Move slide down"
                          className="rounded p-0.5 text-slate-300 transition hover:bg-slate-200 hover:text-slate-600 disabled:pointer-events-none disabled:opacity-20"
                        >
                          {Icons.chevronDown}
                        </button>
                      </div>
                    </div>
                  )
                })}
              </>
            )}
          </div>
        </aside>

        {/* ── Col 3: Editor ── */}
        <main className="flex flex-1 flex-col overflow-hidden">
          {!selectedSlide ? (
            <div className="flex flex-1 flex-col items-center justify-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl border-2 border-dashed border-slate-200">
                <span className="text-slate-300">{Icons.content}</span>
              </div>
              <p className="mt-3 text-sm font-medium text-slate-400">Select a slide to edit</p>
              <p className="mt-1 text-xs text-slate-300">Choose a course, module, then slide</p>
            </div>
          ) : (
            <SlideEditor
              slide={selectedSlide}
              activeMediaType={activeMediaType}
              setActiveMediaType={setActiveMediaType}
              activeTab={activeTab}
              setActiveTab={setActiveTab}
              onContentUpdated={onSlideContentUpdated}
              onDeleted={onSlideDeleted}
              onTitleUpdated={onSlideTitleUpdated}
            />
          )}
        </main>
      </div>

      {/* ── Import Slides modal ── */}
      {importOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-6">
          <div className="flex w-full max-w-2xl flex-col overflow-hidden rounded-xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-800">Import Slides</h3>
                <p className="text-xs text-slate-400">
                  Paste a JSON array of slides for {selectedModule ? loc(selectedModule.title) : 'this module'}.
                </p>
              </div>
              <button onClick={() => { setImportOpen(false); setImportError(null) }}
                className="rounded-md p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600">
                <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <div className="px-5 py-4">
              <textarea
                rows={14}
                value={importText}
                onChange={e => setImportText(e.target.value)}
                placeholder={'[\n  {\n    "title": { "en": "...", "es": "..." },\n    "content": [\n      { "type": "heading", "level": 1, "text": { "en": "...", "es": "..." } },\n      { "type": "paragraph", "text": { "en": "...", "es": "..." } }\n    ]\n  }\n]'}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs leading-relaxed text-slate-700 outline-none focus:border-[#0B4A7C] focus:ring-1 focus:ring-[#0B4A7C]/20"
              />
              <label className="mt-3 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                <input
                  type="checkbox"
                  checked={importReplace}
                  onChange={e => setImportReplace(e.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  <strong>Replace all existing slides</strong> in this module instead of appending — permanently deletes every slide currently in {selectedModule ? loc(selectedModule.title) : 'this module'} before loading the pasted content. Cannot be undone.
                </span>
              </label>
              {importError && (
                <p className="mt-2 text-xs text-red-600">{importError}</p>
              )}
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-slate-100 px-5 py-3">
              <button onClick={() => { setImportOpen(false); setImportError(null) }}
                className="rounded-md px-3 py-1.5 text-xs font-semibold text-slate-500 transition hover:bg-slate-50">
                Cancel
              </button>
              <button onClick={handleBulkImport} disabled={importing || !importText.trim()}
                className="flex items-center gap-1.5 rounded-md px-4 py-1.5 text-xs font-bold text-white transition disabled:opacity-50"
                style={{ background: '#0B4A7C' }}>
                {importing && (
                  <svg className="h-3.5 w-3.5 animate-spin" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                  </svg>
                )}
                {importing ? 'Importing...' : 'Import'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Import Quiz Questions modal ── */}
      {quizImportOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-6">
          <div className="flex w-full max-w-2xl flex-col overflow-hidden rounded-xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-800">Import Quiz Questions</h3>
                <p className="text-xs text-slate-400">
                  Paste a JSON array of questions — appended to {selectedModule ? loc(selectedModule.title) : 'this module'}&rsquo;s quiz. Importing also turns the quiz on for this module.
                </p>
              </div>
              <button onClick={() => { setQuizImportOpen(false); setQuizImportError(null) }}
                className="rounded-md p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600">
                <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <div className="px-5 py-4">
              <textarea
                rows={14}
                value={quizImportText}
                onChange={e => setQuizImportText(e.target.value)}
                placeholder={'[\n  {\n    "question_text": { "en": "...", "es": "..." },\n    "question_type": "multiple_choice",\n    "options": [\n      { "id": "a", "text": { "en": "...", "es": "..." } },\n      { "id": "b", "text": { "en": "...", "es": "..." } }\n    ],\n    "correct_answer": "a",\n    "explanation": { "en": "...", "es": "..." },\n    "points": 20\n  }\n]'}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs leading-relaxed text-slate-700 outline-none focus:border-[#0B4A7C] focus:ring-1 focus:ring-[#0B4A7C]/20"
              />
              {quizImportError && (
                <p className="mt-2 text-xs text-red-600">{quizImportError}</p>
              )}
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-slate-100 px-5 py-3">
              <button onClick={() => { setQuizImportOpen(false); setQuizImportError(null) }}
                className="rounded-md px-3 py-1.5 text-xs font-semibold text-slate-500 transition hover:bg-slate-50">
                Cancel
              </button>
              <button onClick={handleQuizBulkImport} disabled={quizImporting || !quizImportText.trim()}
                className="flex items-center gap-1.5 rounded-md px-4 py-1.5 text-xs font-bold text-white transition disabled:opacity-50"
                style={{ background: '#0B4A7C' }}>
                {quizImporting && (
                  <svg className="h-3.5 w-3.5 animate-spin" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                  </svg>
                )}
                {quizImporting ? 'Importing...' : 'Import'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Import Final Exam modal ── */}
      {examImportOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-6">
          <div className="flex w-full max-w-2xl flex-col overflow-hidden rounded-xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-800">Import Final Exam Questions</h3>
                <p className="text-xs text-slate-400">
                  Paste a JSON array of questions — appended to {selectedCourse ? loc(selectedCourse.title) : 'this course'}&rsquo;s final exam bank (course-wide, not per module).
                </p>
              </div>
              <button onClick={() => { setExamImportOpen(false); setExamImportError(null) }}
                className="rounded-md p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600">
                <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <div className="px-5 py-4">
              <textarea
                rows={14}
                value={examImportText}
                onChange={e => setExamImportText(e.target.value)}
                placeholder={'[\n  {\n    "question_text": { "en": "...", "es": "..." },\n    "options": [\n      { "id": "a", "text": { "en": "...", "es": "..." } },\n      { "id": "b", "text": { "en": "...", "es": "..." } }\n    ],\n    "correct_answer": "a",\n    "explanation": { "en": "...", "es": "..." },\n    "points": 10,\n    "source_module": 1\n  }\n]'}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs leading-relaxed text-slate-700 outline-none focus:border-[#0B4A7C] focus:ring-1 focus:ring-[#0B4A7C]/20"
              />
              {examImportError && (
                <p className="mt-2 text-xs text-red-600">{examImportError}</p>
              )}
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-slate-100 px-5 py-3">
              <button onClick={() => { setExamImportOpen(false); setExamImportError(null) }}
                className="rounded-md px-3 py-1.5 text-xs font-semibold text-slate-500 transition hover:bg-slate-50">
                Cancel
              </button>
              <button onClick={handleExamBulkImport} disabled={examImporting || !examImportText.trim()}
                className="flex items-center gap-1.5 rounded-md px-4 py-1.5 text-xs font-bold text-white transition disabled:opacity-50"
                style={{ background: '#0B4A7C' }}>
                {examImporting && (
                  <svg className="h-3.5 w-3.5 animate-spin" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                  </svg>
                )}
                {examImporting ? 'Importing...' : 'Import'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Edit Course Details modal ── */}
      {editingCourseDetails && selectedCourse && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-6">
          <div className="flex w-full max-w-2xl flex-col overflow-hidden rounded-xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-800">Edit Course Details</h3>
                <p className="text-xs text-slate-400">
                  Description and learning outcomes for {loc(selectedCourse.title)}. Learning outcomes: one item per line.
                </p>
              </div>
              <button onClick={() => { setEditingCourseDetails(false); setCourseDetailsError(null) }}
                className="rounded-md p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600">
                <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <div className="max-h-[70vh] space-y-4 overflow-y-auto px-5 py-4">
              <div>
                <label className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-slate-600">{Icons.flag_en} Description</label>
                <textarea
                  rows={3}
                  value={courseDescEn}
                  onChange={e => setCourseDescEn(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs leading-relaxed text-slate-700 outline-none focus:border-[#0B4A7C] focus:ring-1 focus:ring-[#0B4A7C]/20"
                />
              </div>
              <div>
                <label className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-slate-600">{Icons.flag_es} Descripción</label>
                <textarea
                  rows={3}
                  value={courseDescEs}
                  onChange={e => setCourseDescEs(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs leading-relaxed text-slate-700 outline-none focus:border-[#0B4A7C] focus:ring-1 focus:ring-[#0B4A7C]/20"
                />
              </div>
              <div>
                <label className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-slate-600">{Icons.flag_en} Learning Outcomes (one per line)</label>
                <textarea
                  rows={6}
                  value={courseOutcomesEn}
                  onChange={e => setCourseOutcomesEn(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs leading-relaxed text-slate-700 outline-none focus:border-[#0B4A7C] focus:ring-1 focus:ring-[#0B4A7C]/20"
                />
              </div>
              <div>
                <label className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-slate-600">{Icons.flag_es} Resultados de Aprendizaje (uno por línea)</label>
                <textarea
                  rows={6}
                  value={courseOutcomesEs}
                  onChange={e => setCourseOutcomesEs(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs leading-relaxed text-slate-700 outline-none focus:border-[#0B4A7C] focus:ring-1 focus:ring-[#0B4A7C]/20"
                />
              </div>
              {courseDetailsError && (
                <p className="text-xs text-red-600">{courseDetailsError}</p>
              )}
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-slate-100 px-5 py-3">
              <button onClick={() => { setEditingCourseDetails(false); setCourseDetailsError(null) }}
                className="rounded-md px-3 py-1.5 text-xs font-semibold text-slate-500 transition hover:bg-slate-50">
                Cancel
              </button>
              <button onClick={handleSaveCourseDetails} disabled={savingCourseDetails}
                className="flex items-center gap-1.5 rounded-md px-4 py-1.5 text-xs font-bold text-white transition disabled:opacity-50"
                style={{ background: '#0B4A7C' }}>
                {savingCourseDetails && (
                  <svg className="h-3.5 w-3.5 animate-spin" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                  </svg>
                )}
                {savingCourseDetails ? 'Saving...' : 'Save'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

// ─── Slide Editor ─────────────────────────────────────────────────────────────

function SlideEditor({
  slide, activeMediaType, setActiveMediaType, activeTab, setActiveTab, onContentUpdated, onDeleted, onTitleUpdated,
}: {
  slide: SlideData; activeMediaType: MediaType; setActiveMediaType: (t: MediaType) => void
  activeTab: EditorTab; setActiveTab: (t: EditorTab) => void
  onContentUpdated: (id: string, content: ContentBlock[]) => void
  onDeleted: (id: string) => void
  onTitleUpdated: (id: string, title: LocalizedField) => void
}) {
  const [content,       setContent      ] = useState<ContentBlock[]>(sanitizeContent(slide.content))
  const [uploadMsg,     setUploadMsg    ] = useState<{ type: 'success' | 'error'; text: string } | null>(null)
  const [deleting,      setDeleting     ] = useState(false)
  const [deleteError,   setDeleteError  ] = useState<string | null>(null)
  const [titleEn,       setTitleEn      ] = useState(slide.title?.en || '')
  const [titleEs,       setTitleEs      ] = useState(slide.title?.es || '')
  const [savingTitle,   setSavingTitle  ] = useState(false)
  const [titleError,    setTitleError   ] = useState<string | null>(null)
  const [captionEn,     setCaptionEn    ] = useState('')
  const [captionEs,     setCaptionEs    ] = useState('')
  // Per-lang upload state for video/audio
  const [uploadingEn,   setUploadingEn  ] = useState(false)
  const [uploadingEs,   setUploadingEs  ] = useState(false)
  const [uploadingImg,  setUploadingImg ] = useState(false)
  const [dragOverEn,    setDragOverEn   ] = useState(false)
  const [dragOverEs,    setDragOverEs   ] = useState(false)
  const [dragOverImg,   setDragOverImg  ] = useState(false)
  const fileEnRef  = useRef<HTMLInputElement>(null)
  const fileEsRef  = useRef<HTMLInputElement>(null)
  const fileImgRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    setContent(sanitizeContent(slide.content)); setDeleteError(null)
    setTitleEn(slide.title?.en || ''); setTitleEs(slide.title?.es || ''); setTitleError(null)
  }, [slide.id])

  const titleDirty = titleEn !== (slide.title?.en || '') || titleEs !== (slide.title?.es || '')

  async function saveTitle() {
    setSavingTitle(true); setTitleError(null)
    try {
      const res = await fetch(`/api/admin/slides/${slide.id}/content`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'update_title', title: { en: titleEn, es: titleEs } }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to save title')
      onTitleUpdated(slide.id, data.title)
    } catch (err: any) {
      setTitleError(err.message)
    } finally {
      setSavingTitle(false)
    }
  }

  async function handleDeleteSlide() {
    const label = loc(slide.title) || `Slide ${slide.slide_number}`
    if (!window.confirm(`Delete "${label}"? This permanently removes the slide and its content — this cannot be undone.`)) {
      return
    }
    setDeleting(true); setDeleteError(null)
    try {
      const res = await fetch(`/api/admin/slides/${slide.id}/content`, { method: 'DELETE' })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to delete slide')
      onDeleted(slide.id)
    } catch (err: any) {
      setDeleteError(err.message)
      setDeleting(false)
    }
  }

  const mediaBlocks = content.filter(b => b.type === 'image' || b.type === 'video' || b.type === 'audio')

  async function saveContent(blocks: ContentBlock[]) {
    const res  = await fetch(`/api/admin/slides/${slide.id}/content`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'replace_content', content: blocks }),
    })
    const data = await res.json()
    if (!res.ok) throw new Error(data.error)
    setContent(data.content); onContentUpdated(slide.id, data.content)
    return data.content
  }

  async function removeBlock(index: number) {
    try { await saveContent(content.filter((_, i) => i !== index)) }
    catch (err: any) { setUploadMsg({ type: 'error', text: err.message }) }
  }

  async function moveBlock(index: number, dir: 'up' | 'down') {
    const next = [...content]; const swap = dir === 'up' ? index - 1 : index + 1
    if (swap < 0 || swap >= next.length) return
    ;[next[index], next[swap]] = [next[swap], next[index]]
    await saveContent(next)
  }

  // Where an image block renders: 'side' (default, next to the text — existing
  // behavior) or 'below' (full width beneath all text, e.g. for a large
  // system screenshot).
  async function setImageDisplay(index: number, display: 'side' | 'below') {
    const next = content.map((b, i) => i === index ? { ...b, display } : b)
    try { await saveContent(next) }
    catch (err: any) { setUploadMsg({ type: 'error', text: err.message }) }
  }

  // Upload directly to Supabase Storage from the browser — bypasses Next.js body limit
  async function uploadFile(file: File, type: MediaType): Promise<string> {
    const { createClient } = await import('@/lib/supabase/client')
    const supabase = createClient()

    const BUCKET_MAP: Record<string, string> = {
      image: 'slide-images',
      video: 'slide-videos',
      audio: 'slide-audios',
    }

    const bucket   = BUCKET_MAP[type]
    const ext      = file.name.split('.').pop() || ''
    const safeName = file.name
      .replace(/\.[^/.]+$/, '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9-_]/g, '-')
      .slice(0, 60)
    const path = `${slide.id}/${Date.now()}-${safeName}.${ext}`

    const { data, error } = await supabase.storage
      .from(bucket)
      .upload(path, file, {
        contentType:  file.type,
        cacheControl: '3600',
        upsert:       false,
      })

    if (error) throw new Error(error.message)

    const { data: { publicUrl } } = supabase.storage
      .from(bucket)
      .getPublicUrl(data.path)

    return publicUrl
  }

  // Image upload — single URL
  async function handleImageUpload(file: File) {
    setUploadingImg(true); setUploadMsg(null)
    try {
      const url = await uploadFile(file, 'image')
      const caption = (captionEn || captionEs) ? { en: captionEn, es: captionEs } : undefined
      // Check if image block already exists — update it, else add new
      const existing = content.findIndex(b => b.type === 'image')
      let next: ContentBlock[]
      if (existing >= 0) {
        next = content.map((b, i) => i === existing ? { type: 'image', url, caption } : b)
      } else {
        next = [...content, { type: 'image', url, caption }]
      }
      await saveContent(next)
      setCaptionEn(''); setCaptionEs('')
      setUploadMsg({ type: 'success', text: 'Image uploaded' })
    } catch (err: any) {
      setUploadMsg({ type: 'error', text: err.message })
    } finally { setUploadingImg(false) }
  }

  // Video/Audio bilingual upload — updates url_en or url_es on the block
  async function handleBilingualUpload(file: File, type: 'video' | 'audio', lang: Language) {
    const setUploading = lang === 'en' ? setUploadingEn : setUploadingEs
    setUploading(true); setUploadMsg(null)
    try {
      const url = await uploadFile(file, type)
      const caption = (captionEn || captionEs) ? { en: captionEn, es: captionEs } : undefined
      // Find existing block of this type, or create empty one
      const existing = content.findIndex(b => b.type === type)
      let next: ContentBlock[]
      if (existing >= 0) {
        const block = content[existing] as any
        next = content.map((b, i) => i === existing
          ? { ...block, [`url_${lang}`]: url, caption }
          : b
        )
      } else {
        const newBlock: ContentBlock = type === 'video'
          ? { type: 'video', url_en: lang === 'en' ? url : '', url_es: lang === 'es' ? url : '', caption }
          : { type: 'audio', url_en: lang === 'en' ? url : '', url_es: lang === 'es' ? url : '', caption }
        next = [...content, newBlock]
      }
      await saveContent(next)
      setUploadMsg({ type: 'success', text: `${type === 'video' ? 'Video' : 'Audio'} (${lang.toUpperCase()}) uploaded` })
    } catch (err: any) {
      setUploadMsg({ type: 'error', text: err.message })
    } finally { setUploading(false) }
  }

  return (
    <div className="flex flex-1 flex-col overflow-hidden">

      {/* Slide header */}
      <div className="border-b border-slate-200 bg-white px-6 py-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold tabular-nums text-slate-300">
            {String(slide.slide_number).padStart(2, '0')}
          </span>
          <button onClick={handleDeleteSlide} disabled={deleting}
            className="flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold text-red-500 transition hover:bg-red-50 disabled:opacity-50">
            {deleting ? (
              <svg className="h-3.5 w-3.5 animate-spin" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
              </svg>
            ) : Icons.trash}
            {deleting ? 'Deleting...' : 'Delete Slide'}
          </button>
        </div>

        <div className="mt-2 flex items-center gap-2">
          <div className="relative min-w-0 flex-1">
            <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[9px] font-bold text-slate-300">EN</span>
            <input
              value={titleEn}
              onChange={e => setTitleEn(e.target.value)}
              placeholder={`Slide ${slide.slide_number}`}
              className="w-full rounded-md border border-slate-200 py-1.5 pl-8 pr-2.5 text-sm font-semibold text-slate-800 outline-none focus:border-[#0B4A7C] focus:ring-1 focus:ring-[#0B4A7C]/20"
            />
          </div>
          <div className="relative min-w-0 flex-1">
            <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[9px] font-bold text-slate-300">ES</span>
            <input
              value={titleEs}
              onChange={e => setTitleEs(e.target.value)}
              placeholder={`Diapositiva ${slide.slide_number}`}
              className="w-full rounded-md border border-slate-200 py-1.5 pl-8 pr-2.5 text-sm text-slate-600 outline-none focus:border-[#0B4A7C] focus:ring-1 focus:ring-[#0B4A7C]/20"
            />
          </div>
          {titleDirty && (
            <button onClick={saveTitle} disabled={savingTitle}
              className="shrink-0 rounded-md bg-[#0B4A7C] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#083457] disabled:opacity-50">
              {savingTitle ? 'Saving...' : 'Save'}
            </button>
          )}
        </div>

        {titleError && (
          <p className="mt-1.5 text-xs text-red-600">{titleError}</p>
        )}
        {deleteError && (
          <p className="mt-1.5 text-xs text-red-600">{deleteError}</p>
        )}
      </div>

      {/* Tabs */}
      <div className="border-b border-slate-200 bg-white px-6">
        <div className="flex">
          {(['content', 'media'] as EditorTab[]).map(tab => (
            <button key={tab} onClick={() => setActiveTab(tab)}
              className={`flex items-center gap-2 border-b-2 px-4 py-3 text-xs font-semibold transition ${
                activeTab === tab
                  ? 'border-[#0B4A7C] text-[#0B4A7C]'
                  : 'border-transparent text-slate-400 hover:text-slate-600'
              }`}
            >
              <span>{tab === 'content' ? Icons.content : Icons.media}</span>
              {tab === 'content' ? 'Content' : 'Media'}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-1 overflow-hidden">

        {/* Content tab */}
        {activeTab === 'content' && (
          <ContentEditor
            content={content} slideId={slide.id}
            onSave={saveContent} onRemove={removeBlock} onMove={moveBlock}
          />
        )}

        {/* Media tab */}
        {activeTab === 'media' && (
          <div className="flex flex-1 overflow-hidden">

            {/* Left: Upload panel */}
            <div className="flex w-80 shrink-0 flex-col overflow-y-auto border-r border-slate-200 bg-white">

              {/* Media type selector */}
              <div className="border-b border-slate-100 p-4">
                <div className="flex gap-1 rounded-lg border border-slate-200 p-1">
                  {MEDIA_TYPES.map(type => (
                    <button key={type} onClick={() => { setActiveMediaType(type); setUploadMsg(null) }}
                      className={`flex flex-1 items-center justify-center gap-1.5 rounded-md py-2 text-xs font-semibold transition ${
                        activeMediaType === type ? 'bg-[#0B4A7C] text-white shadow-sm' : 'text-slate-500 hover:text-slate-700'
                      }`}
                    >
                      <span>{type === 'image' ? Icons.image : type === 'video' ? Icons.video : Icons.audio}</span>
                      {MEDIA_CONFIG[type].label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Caption */}
              <div className="border-b border-slate-100 p-4 space-y-2">
                <label className="block text-xs font-semibold uppercase tracking-widest text-slate-400">Caption (optional)</label>
                <div className="flex items-center gap-2">
                  <span className="w-5 text-right text-[10px] font-bold text-slate-300">EN</span>
                  <input value={captionEn} onChange={e => setCaptionEn(e.target.value)} placeholder="English caption"
                    className="flex-1 rounded-md border border-slate-200 px-3 py-1.5 text-xs outline-none focus:border-[#0B4A7C] focus:ring-1 focus:ring-[#0B4A7C]/20" />
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-5 text-right text-[10px] font-bold text-slate-300">ES</span>
                  <input value={captionEs} onChange={e => setCaptionEs(e.target.value)} placeholder="Descripción en español"
                    className="flex-1 rounded-md border border-slate-200 px-3 py-1.5 text-xs outline-none focus:border-[#0B4A7C] focus:ring-1 focus:ring-[#0B4A7C]/20" />
                </div>
              </div>

              {/* Upload zones */}
              <div className="flex-1 overflow-y-auto p-4 space-y-4">

                {/* IMAGE — single upload */}
                {activeMediaType === 'image' && (
                  <DropZone
                    label="Image"
                    hint={MEDIA_CONFIG.image.hint}
                    accept={MEDIA_CONFIG.image.accept}
                    uploading={uploadingImg}
                    dragOver={dragOverImg}
                    onDragOver={() => setDragOverImg(true)}
                    onDragLeave={() => setDragOverImg(false)}
                    onDrop={f => handleImageUpload(f)}
                    inputRef={fileImgRef}
                  />
                )}

                {/* VIDEO — bilingual */}
                {activeMediaType === 'video' && (
                  <div className="space-y-3">
                    <div className="rounded-lg border border-slate-200 overflow-hidden">
                      <div className="flex items-center gap-2 border-b border-slate-100 bg-slate-50 px-3 py-2">
                        <div className="h-2 w-2 rounded-full bg-blue-500" />
                        <span className="text-xs font-bold text-slate-600">English Version</span>
                      </div>
                      <div className="p-3">
                        <DropZone
                          label="Drop English video"
                          hint="MP4, WebM — max 500 MB"
                          accept={MEDIA_CONFIG.video.accept}
                          uploading={uploadingEn}
                          dragOver={dragOverEn}
                          onDragOver={() => setDragOverEn(true)}
                          onDragLeave={() => setDragOverEn(false)}
                          onDrop={f => handleBilingualUpload(f, 'video', 'en')}
                          inputRef={fileEnRef}
                          compact
                        />
                      </div>
                    </div>
                    <div className="rounded-lg border border-slate-200 overflow-hidden">
                      <div className="flex items-center gap-2 border-b border-slate-100 bg-slate-50 px-3 py-2">
                        <div className="h-2 w-2 rounded-full bg-red-500" />
                        <span className="text-xs font-bold text-slate-600">Spanish Version</span>
                      </div>
                      <div className="p-3">
                        <DropZone
                          label="Drop Spanish video"
                          hint="MP4, WebM — max 500 MB"
                          accept={MEDIA_CONFIG.video.accept}
                          uploading={uploadingEs}
                          dragOver={dragOverEs}
                          onDragOver={() => setDragOverEs(true)}
                          onDragLeave={() => setDragOverEs(false)}
                          onDrop={f => handleBilingualUpload(f, 'video', 'es')}
                          inputRef={fileEsRef}
                          compact
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* AUDIO — bilingual */}
                {activeMediaType === 'audio' && (
                  <div className="space-y-3">
                    <div className="rounded-lg border border-slate-200 overflow-hidden">
                      <div className="flex items-center gap-2 border-b border-slate-100 bg-slate-50 px-3 py-2">
                        <div className="h-2 w-2 rounded-full bg-blue-500" />
                        <span className="text-xs font-bold text-slate-600">English Narration</span>
                      </div>
                      <div className="p-3">
                        <DropZone
                          label="Drop English audio"
                          hint="MP3, WAV, AAC — max 50 MB"
                          accept={MEDIA_CONFIG.audio.accept}
                          uploading={uploadingEn}
                          dragOver={dragOverEn}
                          onDragOver={() => setDragOverEn(true)}
                          onDragLeave={() => setDragOverEn(false)}
                          onDrop={f => handleBilingualUpload(f, 'audio', 'en')}
                          inputRef={fileEnRef}
                          compact
                        />
                      </div>
                    </div>
                    <div className="rounded-lg border border-slate-200 overflow-hidden">
                      <div className="flex items-center gap-2 border-b border-slate-100 bg-slate-50 px-3 py-2">
                        <div className="h-2 w-2 rounded-full bg-red-500" />
                        <span className="text-xs font-bold text-slate-600">Spanish Narration</span>
                      </div>
                      <div className="p-3">
                        <DropZone
                          label="Drop Spanish audio"
                          hint="MP3, WAV, AAC — max 50 MB"
                          accept={MEDIA_CONFIG.audio.accept}
                          uploading={uploadingEs}
                          dragOver={dragOverEs}
                          onDragOver={() => setDragOverEs(true)}
                          onDragLeave={() => setDragOverEs(false)}
                          onDrop={f => handleBilingualUpload(f, 'audio', 'es')}
                          inputRef={fileEsRef}
                          compact
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* Status message */}
                {uploadMsg && (
                  <div className={`flex items-center gap-2 rounded-lg px-3 py-2.5 text-xs font-medium ${
                    uploadMsg.type === 'success'
                      ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                      : 'bg-red-50 text-red-700 ring-1 ring-red-200'
                  }`}>
                    {uploadMsg.type === 'success' ? Icons.check : Icons.warning}
                    {uploadMsg.text}
                  </div>
                )}
              </div>
            </div>

            {/* Right: Media blocks list */}
            <div className="flex-1 overflow-y-auto p-5" style={{ background: '#F0F4F8' }}>
              <p className="mb-3 text-xs font-semibold uppercase tracking-widest text-slate-400">
                Media — {mediaBlocks.length} {mediaBlocks.length === 1 ? 'block' : 'blocks'}
              </p>
              {mediaBlocks.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-200 bg-white py-16">
                  <span className="text-slate-200">{Icons.upload}</span>
                  <p className="mt-2 text-xs text-slate-300">No media uploaded yet</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {content.map((block, idx) => {
                    if (block.type !== 'image' && block.type !== 'video' && block.type !== 'audio') return null
                    const caption = 'caption' in block ? loc(block.caption) : ''
                    const bk = block as any
                    return (
                      <div key={idx} className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2.5">
                          <div className="flex items-center gap-2">
                            <span className="text-slate-400">
                              {block.type === 'image' ? Icons.image : block.type === 'video' ? Icons.video : Icons.audio}
                            </span>
                            <span className="text-xs font-semibold capitalize text-slate-600">{block.type}</span>
                            {caption && <span className="text-xs text-slate-300">— {caption}</span>}
                          </div>
                          <button onClick={() => removeBlock(idx)} className="rounded-md p-1 text-slate-300 transition hover:bg-red-50 hover:text-red-500">
                            {Icons.trash}
                          </button>
                        </div>
                        <div className="p-3 space-y-2">
                          {block.type === 'image' && (
                            <>
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img src={bk.url} alt="" className="max-h-40 w-full rounded-lg object-contain bg-slate-50" />
                              <div className="flex items-center gap-1.5">
                                <span className="text-[10px] font-semibold uppercase tracking-widest text-slate-400">Position</span>
                                <div className="flex gap-1 rounded-md border border-slate-200 p-0.5">
                                  <button onClick={() => setImageDisplay(idx, 'side')}
                                    className={`rounded px-2 py-1 text-[10px] font-semibold transition ${
                                      (bk.display ?? 'side') === 'side' ? 'bg-[#0B4A7C] text-white' : 'text-slate-500 hover:text-slate-700'
                                    }`}
                                  >Side (next to text)</button>
                                  <button onClick={() => setImageDisplay(idx, 'below')}
                                    className={`rounded px-2 py-1 text-[10px] font-semibold transition ${
                                      bk.display === 'below' ? 'bg-[#0B4A7C] text-white' : 'text-slate-500 hover:text-slate-700'
                                    }`}
                                  >Below (full width)</button>
                                </div>
                              </div>
                            </>
                          )}
                          {(block.type === 'video' || block.type === 'audio') && (
                            <>
                              {bk.url_en && (
                                <div className="rounded-lg border border-blue-100 bg-blue-50 p-2">
                                  <p className="mb-1 text-[10px] font-bold text-blue-500">EN</p>
                                  {block.type === 'video'
                                    ? <video src={bk.url_en} controls preload="metadata" className="w-full rounded" style={{ maxHeight: 120 }} />
                                    : <audio controls preload="metadata" className="w-full"><source src={bk.url_en} /></audio>
                                  }
                                </div>
                              )}
                              {bk.url_es && (
                                <div className="rounded-lg border border-red-100 bg-red-50 p-2">
                                  <p className="mb-1 text-[10px] font-bold text-red-500">ES</p>
                                  {block.type === 'video'
                                    ? <video src={bk.url_es} controls preload="metadata" className="w-full rounded" style={{ maxHeight: 120 }} />
                                    : <audio controls preload="metadata" className="w-full"><source src={bk.url_es} /></audio>
                                  }
                                </div>
                              )}
                              {!bk.url_en && !bk.url_es && (
                                <p className="text-xs text-slate-300">No files uploaded yet</p>
                              )}
                            </>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

// ─── DropZone Component ────────────────────────────────────────────────────────

function DropZone({
  label, hint, accept, uploading, dragOver,
  onDragOver, onDragLeave, onDrop, inputRef, compact,
}: {
  label: string; hint: string; accept: string
  uploading: boolean; dragOver: boolean
  onDragOver: () => void; onDragLeave: () => void
  onDrop: (f: File) => void
  inputRef: React.RefObject<HTMLInputElement | null>
  compact?: boolean
}) {
  return (
    <div
      onDragOver={e => { e.preventDefault(); onDragOver() }}
      onDragLeave={onDragLeave}
      onDrop={e => { e.preventDefault(); const f = e.dataTransfer.files?.[0]; if (f) onDrop(f) }}
      onClick={() => inputRef.current?.click()}
      className={`flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed transition ${
        compact ? 'py-6' : 'py-10'
      } ${
        dragOver ? 'border-[#0B4A7C] bg-[#0B4A7C]/5' : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50'
      } ${uploading ? 'pointer-events-none opacity-50' : ''}`}
    >
      {uploading ? (
        <>
          <svg className="h-5 w-5 animate-spin text-[#0B4A7C]" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
          </svg>
          <p className="text-xs text-slate-400">Uploading...</p>
        </>
      ) : (
        <>
          {!compact && <span className="text-slate-300">{Icons.upload}</span>}
          <p className="text-xs font-semibold text-slate-600">{label}</p>
          <p className="text-[10px] text-slate-400">{hint}</p>
        </>
      )}
      <input ref={inputRef} type="file" accept={accept} className="hidden"
        onChange={e => { const f = e.target.files?.[0]; if (f) onDrop(f); e.target.value = '' }} />
    </div>
  )
}

// ─── Content Editor ───────────────────────────────────────────────────────────

function ContentEditor({
  content, slideId, onSave, onRemove, onMove,
}: {
  content: ContentBlock[]; slideId: string
  onSave: (b: ContentBlock[]) => Promise<ContentBlock[]>
  onRemove: (i: number) => Promise<void>
  onMove: (i: number, dir: 'up' | 'down') => Promise<void>
}) {
  const [saving,       setSaving      ] = useState(false)
  const [msg,          setMsg         ] = useState<{ type: 'success' | 'error'; text: string } | null>(null)
  const [adding,       setAdding      ] = useState(false)
  const [newType,      setNewType     ] = useState<'heading' | 'paragraph' | 'list' | 'callout' | 'hero'>('paragraph')
  const [localContent, setLocalContent] = useState<ContentBlock[]>(content)

  useEffect(() => { setLocalContent(content) }, [content])

  function updateBlock(index: number, updated: ContentBlock) {
    setLocalContent(prev => prev.map((b, i) => i === index ? updated : b))
  }

  async function handleSaveAll() {
    setSaving(true); setMsg(null)
    try {
      await onSave(localContent)
      setMsg({ type: 'success', text: 'All changes saved' })
      setTimeout(() => setMsg(null), 2500)
    } catch (err: any) {
      setMsg({ type: 'error', text: err.message })
    } finally { setSaving(false) }
  }

  async function handleAddBlock() {
    let newBlock: ContentBlock
    if (newType === 'heading')   newBlock = { type: 'heading',   level: 2, text: { en: '', es: '' } }
    else if (newType === 'list') newBlock = { type: 'list',      ordered: false, items: [{ en: '', es: '' }] }
    else if (newType === 'callout') newBlock = { type: 'callout', variant: 'info', title: { en: '', es: '' }, text: { en: '', es: '' } }
    else if (newType === 'hotspot') newBlock = { type: 'hotspot', image: '', spots: [{ id: 1, x: 50, y: 50, title: { en: '', es: '' }, text: { en: '', es: '' } }] }
    else if (newType === 'hero') newBlock = { type: 'hero', title: { en: '', es: '' }, subtitle: { en: '', es: '' } }
    else                         newBlock = { type: 'paragraph', text: { en: '', es: '' } }
    setLocalContent(prev => [...prev, newBlock])
    setAdding(false)
  }

  const BLOCK_TYPES = [
    { value: 'heading',   label: 'Heading',   desc: 'Section title' },
    { value: 'paragraph', label: 'Paragraph', desc: 'Body text' },
    { value: 'list',      label: 'List',      desc: 'Bullet or numbered' },
    { value: 'callout',   label: 'Callout',   desc: 'Info / tip / warning' },
    { value: 'hotspot',   label: 'Hotspot',   desc: 'Image with markers' },
    { value: 'hero',      label: 'Hero',      desc: 'Full-width title banner' },
  ] as const

  return (
    <div className="flex flex-1 flex-col overflow-hidden">

      {/* Toolbar */}
      <div className="flex items-center justify-between border-b border-slate-200 bg-white px-5 py-2.5">
        <p className="text-xs text-slate-400">
          {localContent.filter(b => ['heading','paragraph','list','callout'].includes(b.type)).length} text block(s)
        </p>
        <div className="flex items-center gap-2">
          {msg && (
            <span className={`flex items-center gap-1.5 text-xs font-medium ${msg.type === 'success' ? 'text-emerald-600' : 'text-red-600'}`}>
              {msg.type === 'success' ? Icons.check : Icons.warning}
              {msg.text}
            </span>
          )}
          <button onClick={() => setAdding(true)}
            className="flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-50">
            {Icons.plus} Add Block
          </button>
          <button onClick={handleSaveAll} disabled={saving}
            className="flex items-center gap-1.5 rounded-md px-4 py-1.5 text-xs font-bold text-white transition disabled:opacity-50"
            style={{ background: '#0B4A7C' }}>
            {saving ? (
              <svg className="h-3.5 w-3.5 animate-spin" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
              </svg>
            ) : Icons.check}
            {saving ? 'Saving...' : 'Save All'}
          </button>
        </div>
      </div>

      {/* Add block panel */}
      {adding && (
        <div className="border-b border-blue-100 bg-blue-50 px-5 py-3">
          <p className="mb-2 text-xs font-semibold text-[#0B4A7C]">Select block type</p>
          <div className="flex flex-wrap gap-2">
            {BLOCK_TYPES.map(bt => (
              <button key={bt.value} onClick={() => setNewType(bt.value)}
                className={`rounded-lg border px-3 py-2 text-left transition ${
                  newType === bt.value
                    ? 'border-[#0B4A7C] bg-[#0B4A7C] text-white'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                }`}
              >
                <p className="text-xs font-semibold">{bt.label}</p>
                <p className={`text-[10px] ${newType === bt.value ? 'text-blue-200' : 'text-slate-400'}`}>{bt.desc}</p>
              </button>
            ))}
            <div className="flex items-center gap-2 pl-2">
              <button onClick={handleAddBlock}
                className="rounded-lg px-4 py-2 text-xs font-bold text-white transition hover:opacity-90"
                style={{ background: '#0B4A7C' }}>
                Add
              </button>
              <button onClick={() => setAdding(false)}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-500 transition hover:bg-slate-50">
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Block list */}
      <div className="flex-1 overflow-y-auto p-5 space-y-3" style={{ background: '#F0F4F8' }}>
        {localContent.length === 0 && (
          <div className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-200 bg-white py-16">
            <p className="text-sm font-medium text-slate-300">No content blocks</p>
            <p className="mt-1 text-xs text-slate-200">Click "Add Block" to get started</p>
          </div>
        )}
        {localContent.map((block, idx) => (
          <BlockEditor
            key={idx} block={block} index={idx} total={localContent.length}
            onChange={updated => updateBlock(idx, updated)}
            onRemove={() => onRemove(idx)}
            onMove={dir => onMove(idx, dir)}
          />
        ))}
      </div>
    </div>
  )
}

// ─── Block Editor ─────────────────────────────────────────────────────────────

function BlockEditor({
  block, index, total, onChange, onRemove, onMove
}: {
  block: ContentBlock; index: number; total: number
  onChange: (b: ContentBlock) => void
  onRemove: () => void
  onMove: (dir: 'up' | 'down') => void
}) {
  const isMedia = block.type === 'image' || block.type === 'video' || block.type === 'audio'
  if (isMedia) return null
  if (block.type === 'hotspot') return <HotspotBlockEditor block={block as any} onChange={onChange as any} />

  const iCls = "w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#0B4A7C] focus:ring-1 focus:ring-[#0B4A7C]/20"
  const tCls = "w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#0B4A7C] focus:ring-1 focus:ring-[#0B4A7C]/20 resize-none"
  const lCls = "block text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-1"

  const BLOCK_LABELS: Record<string, string> = {
    heading: 'Heading', paragraph: 'Paragraph', list: 'List', callout: 'Callout', hotspot: 'Hotspot', hero: 'Hero',
  }

  const CALLOUT_CONFIGS = {
    info:    { bg: 'bg-blue-600',  label: 'Info',    icon: Icons.info },
    tip:     { bg: 'bg-emerald-600', label: 'Tip',   icon: Icons.tip },
    warning: { bg: 'bg-amber-500', label: 'Warning', icon: Icons.warning },
  }

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">

      {/* Block header */}
      <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50 px-4 py-2">
        <div className="flex items-center gap-2">
          <div className="h-5 w-1 rounded-full" style={{ background: '#0B4A7C', opacity: 0.3 }} />
          <span className="text-xs font-semibold text-slate-600">{BLOCK_LABELS[block.type] || block.type}</span>
          <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-bold text-slate-500">#{index + 1}</span>
        </div>
        <div className="flex items-center gap-1">
          <button onClick={() => onMove('up')} disabled={index === 0}
            className="rounded p-1 text-slate-300 transition hover:bg-slate-200 hover:text-slate-500 disabled:opacity-30">
            {Icons.chevronUp}
          </button>
          <button onClick={() => onMove('down')} disabled={index === total - 1}
            className="rounded p-1 text-slate-300 transition hover:bg-slate-200 hover:text-slate-500 disabled:opacity-30">
            {Icons.chevronDown}
          </button>
          <div className="mx-1 h-3 w-px bg-slate-200" />
          <button onClick={onRemove}
            className="rounded p-1 text-slate-300 transition hover:bg-red-50 hover:text-red-500">
            {Icons.trash}
          </button>
        </div>
      </div>

      <div className="p-4 space-y-4">

        {/* HEADING */}
        {block.type === 'heading' && (
          <>
            <div className="flex items-center gap-2">
              <label className={lCls + " !mb-0 mr-1"}>Level</label>
              {[1, 2, 3].map(lvl => (
                <button key={lvl} onClick={() => onChange({ ...block, level: lvl as 1|2|3 })}
                  className={`h-7 w-9 rounded text-xs font-bold transition ${
                    (block.level || 2) === lvl
                      ? 'text-white'
                      : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
                  }`}
                  style={(block.level || 2) === lvl ? { background: '#0B4A7C' } : {}}
                >H{lvl}</button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><label className={lCls}>English</label><input className={iCls} value={block.text.en} placeholder="Heading in English" onChange={e => onChange({ ...block, text: { ...block.text, en: e.target.value } })} /></div>
              <div><label className={lCls}>Spanish</label><input className={iCls} value={block.text.es} placeholder="Encabezado en español" onChange={e => onChange({ ...block, text: { ...block.text, es: e.target.value } })} /></div>
            </div>
          </>
        )}

        {/* PARAGRAPH */}
        {block.type === 'paragraph' && (
          <div className="grid grid-cols-2 gap-3">
            <div><label className={lCls}>English</label><textarea rows={4} className={tCls} value={block.text.en} placeholder="Paragraph in English" onChange={e => onChange({ ...block, text: { ...block.text, en: e.target.value } })} /></div>
            <div><label className={lCls}>Spanish</label><textarea rows={4} className={tCls} value={block.text.es} placeholder="Párrafo en español" onChange={e => onChange({ ...block, text: { ...block.text, es: e.target.value } })} /></div>
          </div>
        )}

        {/* LIST */}
        {block.type === 'list' && (
          <>
            <div className="flex items-center gap-2">
              <label className={lCls + " !mb-0 mr-1"}>Type</label>
              {[{ v: false, l: 'Unordered' }, { v: true, l: 'Ordered' }].map(({ v, l }) => (
                <button key={l} onClick={() => onChange({ ...block, ordered: v })}
                  className={`rounded-md px-3 py-1 text-xs font-semibold transition ${
                    !!block.ordered === v ? 'text-white' : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
                  }`}
                  style={!!block.ordered === v ? { background: '#0B4A7C' } : {}}
                >{l}</button>
              ))}
            </div>
            <div className="space-y-2">
              {block.items.map((item, i) => (
                <div key={i} className="rounded-lg border border-slate-100 bg-slate-50 p-3">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-[10px] font-bold text-slate-400">Item {i + 1}</span>
                    {block.items.length > 1 && (
                      <button onClick={() => onChange({ ...block, items: block.items.filter((_, j) => j !== i) })}
                        className="text-[10px] font-semibold text-red-400 hover:text-red-600">Remove</button>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input className={iCls} value={item.en} placeholder="English" onChange={e => onChange({ ...block, items: block.items.map((it, j) => j === i ? { ...it, en: e.target.value } : it) })} />
                    <input className={iCls} value={item.es} placeholder="Español"  onChange={e => onChange({ ...block, items: block.items.map((it, j) => j === i ? { ...it, es: e.target.value } : it) })} />
                  </div>
                </div>
              ))}
              <button onClick={() => onChange({ ...block, items: [...block.items, { en: '', es: '' }] })}
                className="flex items-center gap-1.5 text-xs font-semibold transition"
                style={{ color: '#0B4A7C' }}>
                {Icons.plus} Add Item
              </button>
            </div>
          </>
        )}

        {/* CALLOUT */}
        {block.type === 'callout' && (
          <>
            <div className="flex items-center gap-2">
              <label className={lCls + " !mb-0 mr-1"}>Variant</label>
              {(Object.entries(CALLOUT_CONFIGS) as [string, any][]).map(([v, cfg]) => (
                <button key={v} onClick={() => onChange({ ...block, variant: v })}
                  className={`flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-semibold transition ${
                    block.variant === v ? `${cfg.bg} text-white` : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
                  }`}
                >
                  <span>{cfg.icon}</span>{cfg.label}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><label className={lCls}>Title — English</label><input className={iCls} value={block.title?.en || ''} placeholder="Optional title" onChange={e => onChange({ ...block, title: { ...(block.title || { en: '', es: '' }), en: e.target.value } })} /></div>
              <div><label className={lCls}>Title — Spanish</label><input className={iCls} value={block.title?.es || ''} placeholder="Título opcional" onChange={e => onChange({ ...block, title: { ...(block.title || { en: '', es: '' }), es: e.target.value } })} /></div>
              <div><label className={lCls}>Text — English</label><textarea rows={3} className={tCls} value={block.text.en} placeholder="Callout text in English" onChange={e => onChange({ ...block, text: { ...block.text, en: e.target.value } })} /></div>
              <div><label className={lCls}>Text — Spanish</label><textarea rows={3} className={tCls} value={block.text.es} placeholder="Texto en español" onChange={e => onChange({ ...block, text: { ...block.text, es: e.target.value } })} /></div>
            </div>
          </>
        )}

        {/* HERO */}
        {block.type === 'hero' && (
          <div className="grid grid-cols-2 gap-3">
            <div><label className={lCls}>Title — English</label><input className={iCls} value={block.title.en} placeholder="e.g. ICMS 3.0" onChange={e => onChange({ ...block, title: { ...block.title, en: e.target.value } })} /></div>
            <div><label className={lCls}>Title — Spanish</label><input className={iCls} value={block.title.es} placeholder="p. ej. ICMS 3.0" onChange={e => onChange({ ...block, title: { ...block.title, es: e.target.value } })} /></div>
            <div><label className={lCls}>Subtitle — English</label><input className={iCls} value={block.subtitle?.en || ''} placeholder="e.g. Online Course" onChange={e => onChange({ ...block, subtitle: { ...(block.subtitle || { en: '', es: '' }), en: e.target.value } })} /></div>
            <div><label className={lCls}>Subtitle — Spanish</label><input className={iCls} value={block.subtitle?.es || ''} placeholder="p. ej. Curso en Línea" onChange={e => onChange({ ...block, subtitle: { ...(block.subtitle || { en: '', es: '' }), es: e.target.value } })} /></div>
          </div>
        )}

      </div>
    </div>
  )
}

// ─── Hotspot Block Editor ──────────────────────────────────────────────────────

function HotspotBlockEditor({
  block,
  onChange,
}: {
  block: { type: 'hotspot'; image: string; caption?: LocalizedField; spots: HotspotSpot[]; phoneFrame?: boolean }
  onChange: (b: any) => void
}) {
  const [activeSpot, setActiveSpot] = useState<number | null>(null)
  const [uploading, setUploading]   = useState(false)
  const [uploadMsg, setUploadMsg]   = useState<string | null>(null)
  // Phone-frame mode: fixed phone-shaped box, so marker position is
  // measured against the rendered image content (letterboxing expected).
  const { containerRef, imgRef: previewImgRef, onImgLoad, markerStyle, pointToImageXY } = useContainedImageMarkers(block.image)
  // Flat mode: box matches the image's own aspect ratio (no letterboxing),
  // so plain % of the box is already % of the image.
  const { imgRef: flatImgRef, onImgLoad: onFlatImgLoad, aspectRatio } = useImageAspectRatio(block.image)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const iCls = "w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#0B4A7C] focus:ring-1 focus:ring-[#0B4A7C]/20"
  const lCls = "block text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-1"

  async function handleImageUpload(file: File) {
    setUploading(true); setUploadMsg(null)
    try {
      const { createClient } = await import('@/lib/supabase/client')
      const supabase  = createClient()
      const ext       = file.name.split('.').pop() || 'png'
      const safeName  = file.name.replace(/\.[^/.]+$/, '').replace(/[^a-zA-Z0-9-_]/g, '-').slice(0, 60)
      const path      = `hotspot/${Date.now()}-${safeName}.${ext}`
      const { data, error } = await supabase.storage.from('slide-images').upload(path, file, { contentType: file.type, upsert: false })
      if (error) throw new Error(error.message)
      const { data: { publicUrl } } = supabase.storage.from('slide-images').getPublicUrl(data.path)
      onChange({ ...block, image: publicUrl })
      setUploadMsg('Image uploaded')
    } catch (err: any) {
      setUploadMsg(`Error: ${err.message}`)
    } finally { setUploading(false) }
  }

  function addSpot() {
    const nextId = (block.spots.length > 0 ? Math.max(...block.spots.map(s => s.id)) : 0) + 1
    onChange({ ...block, spots: [...block.spots, { id: nextId, x: 50, y: 50, title: { en: '', es: '' }, text: { en: '', es: '' } }] })
    setActiveSpot(nextId)
  }

  function removeSpot(id: number) {
    onChange({ ...block, spots: block.spots.filter(s => s.id !== id) })
    if (activeSpot === id) setActiveSpot(null)
  }

  function updateSpot(id: number, updates: Partial<HotspotSpot>) {
    onChange({ ...block, spots: block.spots.map(s => s.id === id ? { ...s, ...updates } : s) })
  }

  const spot = block.spots.find(s => s.id === activeSpot)

  return (
    <div className="space-y-4 p-4">

      {/* Image upload */}
      <div>
        <label className={lCls}>Background Image</label>
        {block.image ? (
          <div className="relative group">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={block.image} alt="" className="w-full max-h-64 object-contain rounded-lg border border-slate-200 bg-slate-50" />
            <button onClick={() => fileInputRef.current?.click()}
              className="absolute inset-0 flex items-center justify-center rounded-lg bg-black/40 opacity-0 group-hover:opacity-100 transition text-white text-xs font-semibold">
              Change image
            </button>
          </div>
        ) : (
          <div onClick={() => fileInputRef.current?.click()}
            className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-200 py-8 hover:border-slate-300 hover:bg-slate-50 transition">
            {uploading
              ? <svg className="h-6 w-6 animate-spin text-[#0B4A7C]" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/></svg>
              : <p className="text-sm font-semibold text-slate-500">Click to upload background image</p>
            }
          </div>
        )}
        <input ref={fileInputRef} type="file" accept="image/*" className="hidden"
          onChange={e => { const f = e.target.files?.[0]; if (f) handleImageUpload(f); e.target.value = '' }} />
        {uploadMsg && <p className="mt-1 text-xs text-emerald-600">{uploadMsg}</p>}
      </div>

      {/* Phone frame toggle */}
      <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
        <div>
          <p className="text-xs font-semibold text-slate-700">Phone Frame</p>
          <p className="text-[10px] text-slate-400">Wrap image in a smartphone mockup</p>
        </div>
        <button
          onClick={() => onChange({ ...block, phoneFrame: !block.phoneFrame })}
          className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${block.phoneFrame ? 'bg-[#0B4A7C]' : 'bg-slate-300'}`}
        >
          <span className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${block.phoneFrame ? 'translate-x-4' : 'translate-x-1'}`} />
        </button>
      </div>

      {/* Hotspot preview with clickable markers.
          Phone-frame mode: fixed phone-shaped box, so position is measured
          against the rendered image content (letterboxing is expected).
          Flat mode: box matches the image's own aspect ratio, so plain %
          of the box already equals % of the image — no correction needed. */}
      {block.image && (() => {
        const onFramePositionClick = (e: MouseEvent<HTMLDivElement>) => {
          if (!activeSpot) return
          const { x, y } = pointToImageXY(e.clientX, e.clientY)
          updateSpot(activeSpot, { x, y })
        }
        const onFlatPositionClick = (e: MouseEvent<HTMLDivElement>) => {
          if (!activeSpot) return
          const rect = (e.currentTarget as HTMLDivElement).getBoundingClientRect()
          const x = Math.round(((e.clientX - rect.left) / rect.width) * 100)
          const y = Math.round(((e.clientY - rect.top) / rect.height) * 100)
          updateSpot(activeSpot, { x, y })
        }
        const markerButtons = (style: (s: HotspotSpot) => { left: string; top: string }) => (
          <>
            {block.spots.map(s => (
              <button key={s.id} onClick={e => { e.stopPropagation(); setActiveSpot(activeSpot === s.id ? null : s.id) }}
                style={style(s)}
                className={`absolute -translate-x-1/2 -translate-y-1/2 z-10 flex h-7 w-7 items-center justify-center rounded-full border-2 text-xs font-bold transition ${
                  activeSpot === s.id ? 'border-white bg-[#0B4A7C] text-white scale-125 ring-2 ring-blue-300' : 'border-white bg-[#0B4A7C]/80 text-white hover:scale-110'
                }`}
              >{s.id}</button>
            ))}
          </>
        )
        return (
          <div>
            <label className={lCls}>Marker Positions — click image to reposition selected marker</label>
            {block.phoneFrame ? (
              <div className="flex justify-center rounded-lg border border-slate-200 bg-slate-900 py-6">
                <div className="relative mx-auto" style={{ width: 200 }}>
                  <div className="relative rounded-[2.5rem] border-[8px] border-gray-800 bg-gray-800 shadow-2xl overflow-hidden" style={{ paddingTop: '216%' }}>
                    <div className="absolute top-0 left-0 right-0 h-6 bg-gray-900 z-20 flex items-center justify-center">
                      <div className="w-20 h-3 bg-gray-800 rounded-full" />
                    </div>
                    <div ref={containerRef} className="absolute inset-0 top-6 bottom-4 overflow-hidden z-10" style={{ cursor: activeSpot ? 'crosshair' : 'default' }} onClick={onFramePositionClick}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img ref={previewImgRef} src={block.image} alt="" onLoad={onImgLoad} className="w-full h-full object-contain block bg-gray-50" />
                      {markerButtons(s => markerStyle(s.x, s.y))}
                    </div>
                    <div className="absolute bottom-1.5 left-0 right-0 flex justify-center z-20">
                      <div className="w-16 h-1 bg-gray-600 rounded-full" />
                    </div>
                  </div>
                  <div className="absolute -right-3 top-20 w-1.5 h-8 bg-gray-700 rounded-r-sm" />
                  <div className="absolute -left-3 top-16 w-1.5 h-6 bg-gray-700 rounded-l-sm" />
                  <div className="absolute -left-3 top-24 w-1.5 h-6 bg-gray-700 rounded-l-sm" />
                </div>
              </div>
            ) : (
              <div className="relative w-full rounded-lg overflow-hidden border border-slate-200 bg-slate-900" style={{ aspectRatio: String(aspectRatio || 16 / 9), cursor: activeSpot ? 'crosshair' : 'default' }} onClick={onFlatPositionClick}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img ref={flatImgRef} src={block.image} alt="" onLoad={onFlatImgLoad} className="w-full h-full object-contain block bg-gray-50" />
                {markerButtons(s => ({ left: `${s.x}%`, top: `${s.y}%` }))}
              </div>
            )}
            {activeSpot && <p className="mt-1.5 text-center text-[10px] text-slate-400">Click on image to move marker {activeSpot}</p>}
          </div>
        )
      })()}

      {/* Spot list */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <label className={lCls + " !mb-0"}>Markers ({block.spots.length})</label>
          <button onClick={addSpot}
            className="flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold text-white transition"
            style={{ background: '#0B4A7C' }}>
            {Icons.plus} Add marker
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5 mb-3">
          {block.spots.map(s => (
            <button key={s.id} onClick={() => setActiveSpot(activeSpot === s.id ? null : s.id)}
              className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold border-2 transition ${
                activeSpot === s.id ? 'border-[#0B4A7C] bg-[#0B4A7C] text-white' : 'border-slate-300 bg-white text-slate-600 hover:border-[#0B4A7C]'
              }`}
            >{s.id}</button>
          ))}
        </div>

        {/* Selected spot editor */}
        {spot && (
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-600">Marker {spot.id}</span>
              <button onClick={() => removeSpot(spot.id)} className="text-[10px] font-semibold text-red-400 hover:text-red-600">Remove</button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="flex items-center gap-1.5">
                <label className="text-[10px] font-bold text-slate-400 w-3">X</label>
                <input type="number" min={0} max={100} value={spot.x} className={iCls + " text-xs"}
                  onChange={e => updateSpot(spot.id, { x: Number(e.target.value) })} />
              </div>
              <div className="flex items-center gap-1.5">
                <label className="text-[10px] font-bold text-slate-400 w-3">Y</label>
                <input type="number" min={0} max={100} value={spot.y} className={iCls + " text-xs"}
                  onChange={e => updateSpot(spot.id, { y: Number(e.target.value) })} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className={lCls}>Title EN</label>
                <input className={iCls} value={spot.title.en} placeholder="English title"
                  onChange={e => updateSpot(spot.id, { title: { ...spot.title, en: e.target.value } })} />
              </div>
              <div>
                <label className={lCls}>Title ES</label>
                <input className={iCls} value={spot.title.es} placeholder="Título español"
                  onChange={e => updateSpot(spot.id, { title: { ...spot.title, es: e.target.value } })} />
              </div>
              <div>
                <label className={lCls}>Content EN</label>
                <textarea rows={3} className={iCls.replace('text-sm', 'text-xs') + " resize-none"} value={spot.text.en} placeholder="English content"
                  onChange={e => updateSpot(spot.id, { text: { ...spot.text, en: e.target.value } })} />
              </div>
              <div>
                <label className={lCls}>Content ES</label>
                <textarea rows={3} className={iCls.replace('text-sm', 'text-xs') + " resize-none"} value={spot.text.es} placeholder="Contenido español"
                  onChange={e => updateSpot(spot.id, { text: { ...spot.text, es: e.target.value } })} />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Caption */}
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className={lCls}>Caption EN</label>
          <input className={iCls} value={block.caption?.en || ''} placeholder="English caption"
            onChange={e => onChange({ ...block, caption: { ...(block.caption || { en: '', es: '' }), en: e.target.value } })} />
        </div>
        <div>
          <label className={lCls}>Caption ES</label>
          <input className={iCls} value={block.caption?.es || ''} placeholder="Descripción español"
            onChange={e => onChange({ ...block, caption: { ...(block.caption || { en: '', es: '' }), es: e.target.value } })} />
        </div>
      </div>
    </div>
  )
}
