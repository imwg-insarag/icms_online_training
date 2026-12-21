// src/lib/certificate/text.ts
// Localized certificate copy — shared by the interactive certificate page and
// the server-rendered print page, so both always show the exact same wording.
import { tr, fill, localeFor } from '@/lib/i18n/core';
import type { Language } from '@/lib/i18n/core';

export type Lang = Language;

export function getCertificateStrings(lang: Lang, certNumber: string) {
  return {
    line1:   tr({ en: 'This Certificate is awarded to', es: 'Este Certificado es otorgado a' }, lang),
    recLine: tr({ en: 'in recognition of the successful completion of the online course on the', es: 'en reconocimiento por la exitosa finalización del Curso en el' }, lang),
    conf:    tr({ en: 'in accordance with INSARAG and ICMS Methodology and Guidelines.', es: 'de conformidad con la Metodología y las Directrices de INSARAG e ICMS.' }, lang),
    certNo:  fill(tr({ en: 'Certificate No.: {certNumber}', es: 'Certificado N.º: {certNumber}' }, lang), { certNumber }),
  }
}

export function formatCertificateDate(isoDate: string, lang: Lang): string {
  return new Date(isoDate).toLocaleDateString(
    localeFor(lang),
    { year: 'numeric', month: 'long', day: 'numeric' }
  )
}
