// src/lib/certificate/signing.ts
// The /certificate-print page renders whatever name/course/date it is given,
// and it has to be publicly reachable (Puppeteer has no session). Without a
// signature anyone could open it with their own query string and print an
// official-looking INSARAG certificate. The PDF route signs the exact
// parameters it sends; the print page refuses to render anything unsigned.
//
// Requires the CERTIFICATE_SIGNING_SECRET environment variable (any long
// random string, e.g. `openssl rand -hex 32`). In development the check is
// skipped when the variable is missing, so local work keeps running.

import { createHmac, timingSafeEqual } from 'crypto'

export const SIGNED_PARAMS = ['name', 'course', 'date', 'certNumber', 'lang', 'signatureUrl', 'exp'] as const
const MAX_AGE_SECONDS = 120

function secret(): string | undefined {
  return process.env.CERTIFICATE_SIGNING_SECRET || undefined
}

function payload(params: Record<string, string | undefined>): string {
  return SIGNED_PARAMS.map((k) => `${k}=${params[k] ?? ''}`).join('\n')
}

/** Adds `exp` and `sig` to the print URL's parameters. */
export function signPrintParams(url: URL): void {
  const exp = String(Math.floor(Date.now() / 1000) + MAX_AGE_SECONDS)
  url.searchParams.set('exp', exp)
  const s = secret()
  if (!s) return
  const values = Object.fromEntries(SIGNED_PARAMS.map((k) => [k, url.searchParams.get(k) ?? undefined]))
  url.searchParams.set('sig', createHmac('sha256', s).update(payload(values)).digest('hex'))
}

export function verifyPrintParams(params: Record<string, string | undefined>): boolean {
  const s = secret()
  if (!s) {
    if (process.env.NODE_ENV !== 'production') return true
    console.error('CERTIFICATE_SIGNING_SECRET is not set — refusing to render /certificate-print')
    return false
  }
  const exp = Number(params.exp)
  if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) return false
  const expected = createHmac('sha256', s).update(payload(params)).digest()
  const given = Buffer.from(params.sig ?? '', 'hex')
  return given.length === expected.length && timingSafeEqual(given, expected)
}
