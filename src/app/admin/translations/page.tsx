// src/app/admin/translations/page.tsx
// Admin panel — export a course's texts for translation and import the
// translated file back (pt, tr, zh, ja, ko, ru, ar, or Spanish corrections).
// Protected: admin role only

import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import TranslationsClient from '@/components/admin/TranslationsClient'

export const dynamic = 'force-dynamic'

export default async function TranslationsPage() {
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/auth?tab=signin&redirectTo=/admin/translations')

  const { data: profile } = await supabase.from('profiles').select('user_role').eq('id', user.id).single()
  if ((profile as { user_role: string | null } | null)?.user_role !== 'admin') redirect('/dashboard')

  const { data: courses } = await supabase.from('courses').select('slug').order('slug')
  const slugs = ((courses ?? []) as { slug: string }[]).map((c) => c.slug)

  return <TranslationsClient courseSlugs={slugs} />
}
