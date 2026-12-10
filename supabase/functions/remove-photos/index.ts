// Deletes photo files once nothing on CourtLink uses them. The database calls this right after the change.
//
// Court photos (bucket court-photos): removed by the person who added them, by an admin, or with their court.
// Chat photos (bucket chat-photos): encrypted .bin files (older ones are .jpg), from deleted chats and accounts,
// after 90 days, when a report that held them closes, or an upload that was never sent. To move chat photos to
// Cloudflare R2 later, this function and src/lib/chatPhotos.js are the two places that change.
// Profile photos (buckets profile-photos for adults, teen-profile-photos for under 18s): replaced or removed
// photos, photos of deleted accounts, and uploads that were never set. A photo kept with a report stays.
//
// Only the database can call this: each request carries a secret that only the database knows.
// A file is never deleted while something still shows it.

import { createClient } from 'npm:@supabase/supabase-js@2'

const BUCKETS: Record<string, RegExp> = {
  'court-photos': /^[0-9a-f-]{36}\/[0-9a-f-]{36}\.jpg$/,
  'chat-photos': /^[0-9a-f-]{36}\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.(jpg|bin)$/,
  'profile-photos': /^[0-9a-f-]{36}\/[0-9a-f-]{36}\.jpg$/,
  'teen-profile-photos': /^[0-9a-f-]{36}\/[0-9a-f-]{36}\.jpg$/,
}
const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false },
})

let webhookSecret: string | null = null
async function expectedSecret(): Promise<string | null> {
  if (webhookSecret) return webhookSecret
  const { data, error } = await supabase.rpc('push_config')
  if (error) throw error
  webhookSecret = (data as { webhook_secret?: string } | null)?.webhook_secret ?? null
  return webhookSecret
}

function reply(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

// Compares secrets without leaking how much of a guess was right.
function sameSecret(a: string, b: string) {
  if (!a || !b || a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

// The paths from this list that something still uses, so they must stay.
async function stillUsed(bucket: string, paths: string[]): Promise<Set<string>> {
  if (bucket === 'court-photos') {
    const { data, error } = await supabase.from('court_photos').select('path').in('path', paths)
    if (error) throw error
    return new Set((data ?? []).map((r: { path: string }) => r.path))
  }
  if (bucket === 'profile-photos' || bucket === 'teen-profile-photos') {
    const { data, error } = await supabase.rpc('profile_photo_paths_in_use', { p_bucket: bucket, p_paths: paths })
    if (error) throw error
    return new Set((data as string[] | null) ?? [])
  }
  const { data, error } = await supabase.rpc('chat_photo_paths_in_use', { p_paths: paths })
  if (error) throw error
  return new Set((data as string[] | null) ?? [])
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return reply({ error: 'Use POST' }, 405)
  try {
    const expected = await expectedSecret()
    if (!sameSecret(req.headers.get('x-courtlink-secret') ?? '', expected ?? '')) return reply({ error: 'Unauthorized' }, 401)
  } catch (e) {
    console.error('secret lookup failed', e)
    return reply({ error: 'Not ready' }, 503)
  }

  let body: { bucket?: unknown; paths?: unknown }
  try {
    body = await req.json()
  } catch {
    return reply({ error: 'Bad request' }, 400)
  }
  const bucket = typeof body.bucket === 'string' ? body.bucket : 'court-photos'
  const pattern = BUCKETS[bucket]
  if (!pattern) return reply({ error: 'Unknown bucket' }, 400)
  const paths = Array.isArray(body.paths) ? [...new Set(body.paths.filter((p): p is string => typeof p === 'string' && pattern.test(p)))].slice(0, 200) : []
  if (!paths.length) return reply({ removed: 0 })

  let keep: Set<string>
  try {
    keep = await stillUsed(bucket, paths)
  } catch (e) {
    console.error('photo lookup failed', e)
    return reply({ error: 'Lookup failed' }, 500)
  }
  const gone = paths.filter((p) => !keep.has(p))
  if (!gone.length) return reply({ removed: 0 })

  const { error } = await supabase.storage.from(bucket).remove(gone)
  if (error) {
    console.error('storage remove failed', error)
    return reply({ error: 'Remove failed' }, 500)
  }
  return reply({ removed: gone.length })
})
