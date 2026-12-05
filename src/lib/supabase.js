import { createClient } from '@supabase/supabase-js'

// CourtLink's Supabase project. The publishable key is meant to be public: it only lets the
// website ask the database for things, and the database's own access rules decide the answer.
// Never put a secret key (sb_secret_...) in this file.
export const SUPABASE_URL = 'https://udgaplnomqetrbbrseht.supabase.co'
export const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_JVkHTFVR4E1E1VGx6Tc5MQ_8Lfekf1H'

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true },
})
