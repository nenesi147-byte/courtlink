import { createClient } from '@supabase/supabase-js'

// CourtLink's Supabase project. The publishable key is meant to be public: it only lets the
// website ask the database for things, and the database's own access rules decide the answer.
// Never put a secret key (sb_secret_...) in this file.
export const SUPABASE_URL = 'https://udgaplnomqetrbbrseht.supabase.co'
export const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_JVkHTFVR4E1E1VGx6Tc5MQ_8Lfekf1H'

// A password reset link opens the site with "type=recovery" in the address. Read it before the
// database client tidies the address up, so the reset page knows the visit came from that link.
export const openedFromRecoveryLink =
  typeof window !== 'undefined' && /(^#|&)type=recovery(&|$)/.test(window.location.hash || '')

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true },
})
