// src/components/courses/CertificateClient.tsx
'use client'
import type { Language, LocalizedText } from '@/lib/i18n/core';
import { tr, fill, localeFor } from '@/lib/i18n/core';

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import CertificateSheet, { CERT_WIDTH, CERT_HEIGHT } from './CertificateSheet'

type Lang = Language;

function loc(f: LocalizedText | string | null | undefined, l: Lang): string {
  return tr(f, l)
}

interface Props {
  courseTitle:       LocalizedText
  courseSlug:        string
  fullName:          string
  completionDate:    string
  certNumber:        string
  language:          Lang
  signatureUrl?:     string
  fromCertificates?: boolean
  score?:            number
}

const BLUE = '#0B4A7C'

export default function CertificateClient({
  courseTitle, courseSlug, fullName, completionDate,
  certNumber, language, signatureUrl,
}: Props) {
  const [generating, setGenerating] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // The certificate preview below reuses CertificateSheet at its native,
  // fixed pixel size (same component the server renders to PDF via
  // Puppeteer, which must stay untouched). On a phone-width screen that
  // fixed size would otherwise force horizontal scrolling, so scale the
  // preview down to fit the viewport — this only affects the on-screen
  // preview's transform, never the component's actual markup or the PDF.
  const certWrapperRef = useRef<HTMLDivElement>(null)
  const [certScale, setCertScale] = useState(1)

  useEffect(() => {
    const el = certWrapperRef.current
    if (!el) return

    const updateScale = () => {
      const available = el.clientWidth
      setCertScale(available > 0 ? Math.min(1, available / CERT_WIDTH) : 1)
    }

    updateScale()
    const observer = new ResizeObserver(updateScale)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  const formattedDate = new Date(completionDate).toLocaleDateString(
    localeFor(language),
    { year: 'numeric', month: 'long', day: 'numeric' }
  )

  const T = {
    line1:      tr({ en: 'This Certificate is awarded to', es: 'Este Certificado es otorgado a' }, language),
    recLine:    tr({ en: 'in recognition of the successful completion of the online course on the', es: 'en reconocimiento por la exitosa finalización del Curso en el' }, language),
    conf:       tr({ en: 'in accordance with INSARAG and ICMS Methodology and Guidelines.', es: 'de conformidad con la Metodología y las Directrices de INSARAG e ICMS.' }, language),
    certNo:     fill(tr({ en: 'Certificate No.: {certNumber}', es: 'Certificado N.º: {certNumber}' }, language), { certNumber }),
    myCerts:    tr({ en: 'My Certificates', es: 'Mis Certificados' }, language),
    back:       tr({ en: 'Back to Course', es: 'Volver al Curso' }, language),
    download:   tr({ en: 'Download PDF', es: 'Descargar PDF' }, language),
    generating: tr({ en: 'Generating PDF...', es: 'Generando PDF...' }, language),
    hint:       tr({ en: 'The downloaded PDF is identical to the preview shown below.', es: 'El PDF descargado es idéntico a la vista previa que se muestra abajo.' }, language),
    errorMsg:   tr({ en: 'Failed to generate the PDF. Please try again.', es: 'No se pudo generar el PDF. Inténtalo de nuevo.' }, language),
  }

  const courseText = loc(courseTitle, language)

  const handleDownload = useCallback(async () => {
    if (generating) return
    setGenerating(true)
    setError(null)

    try {
      const url = `/api/certificates/pdf?slug=${encodeURIComponent(courseSlug)}&lang=${language}`
      const res = await fetch(url)

      if (!res.ok) {
        const data = await res.json().catch(() => null)
        throw new Error(data?.error || `Request failed (${res.status})`)
      }

      const blob = await res.blob()
      const objectUrl = URL.createObjectURL(blob)

      const safeName = fullName
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/\s+/g, '-')
        .replace(/[^a-zA-Z0-9-_]/g, '')

      const a = document.createElement('a')
      a.href = objectUrl
      a.download = `ICMS-Certificate-${safeName}.pdf`
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(objectUrl)
    } catch (err: any) {
      console.error('Certificate PDF generation failed:', err)
      setError(T.errorMsg)
    } finally {
      setGenerating(false)
    }
  }, [courseSlug, language, fullName, generating, T.errorMsg])

  return (
    <div style={{ minHeight: '100vh', background: '#d1d5db' }}>
      <div style={{ maxWidth: 900, margin: '0 auto', padding: '24px 24px 0' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 16, marginBottom: 24 }}>
          <div>
            <h1 style={{ fontSize: 20, fontWeight: 700, color: '#111827', margin: 0 }}>
              {tr({ en: 'Your Certificate', es: 'Tu Certificado' }, language)}
            </h1>
            <p style={{ fontSize: 12, color: '#9ca3af', margin: '4px 0 0' }}>{T.hint}</p>
            {error && (
              <p style={{ fontSize: 12, color: '#dc2626', margin: '4px 0 0' }}>{error}</p>
            )}
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
            <Link href="/certificates" style={{ borderRadius: 8, border: '1px solid #e5e7eb', background: '#fff', padding: '10px 20px', fontSize: 14, fontWeight: 600, color: '#4b5563', textDecoration: 'none' }}>
              ← {T.myCerts}
            </Link>
            <Link href={`/courses/${courseSlug}`} style={{ borderRadius: 8, border: '1px solid #e5e7eb', background: '#fff', padding: '10px 20px', fontSize: 14, fontWeight: 600, color: '#4b5563', textDecoration: 'none' }}>
              ← {T.back}
            </Link>
            <button
              onClick={handleDownload}
              disabled={generating}
              style={{
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 8,
                background: BLUE, border: 'none', padding: '10px 24px', fontSize: 14,
                fontWeight: 700, color: '#fff', minWidth: 190,
                cursor: generating ? 'default' : 'pointer',
                opacity: generating ? 0.7 : 1,
              }}
            >
              {generating ? (
                <svg width="16" height="16" viewBox="0 0 24 24" style={{ animation: 'cert-spin 0.8s linear infinite' }}>
                  <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" opacity="0.25" />
                  <path d="M4 12a8 8 0 018-8" stroke="currentColor" strokeWidth="4" fill="none" strokeLinecap="round" />
                </svg>
              ) : (
                <svg width="16" height="16" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3M3 17V7a2 2 0 012-2h6l2 2h6a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2z"/>
                </svg>
              )}
              {generating ? T.generating : T.download}
            </button>
          </div>
        </div>
      </div>

      <style dangerouslySetInnerHTML={{ __html: `
        @keyframes cert-spin { to { transform: rotate(360deg); } }
      `}} />

      {/* Certificate preview — the exact same component (CertificateSheet) is
          rendered server-side by Puppeteer to produce the downloaded PDF. */}
      <div ref={certWrapperRef} style={{ padding: '0 24px 64px' }}>
        <div style={{ width: '100%', height: CERT_HEIGHT * certScale, display: 'flex', justifyContent: 'center' }}>
          <div
            style={{
              boxShadow: '0 25px 60px -10px rgba(0,0,0,0.35)',
              transform: `scale(${certScale})`,
              transformOrigin: 'top center',
            }}
          >
            <CertificateSheet
              fullName={fullName} courseText={courseText} formattedDate={formattedDate}
              certNo={T.certNo} signatureUrl={signatureUrl} line1={T.line1}
              recLine={T.recLine} conf={T.conf}
              lang={language}
            />
          </div>
        </div>
      </div>
    </div>
  )
}
