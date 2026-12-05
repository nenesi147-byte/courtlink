// Deletes court photo files once their photo is gone from CourtLink: removed by the person who added it,
// removed by an admin, or removed along with its court. The database calls this right after the delete.
//
// Only the database can call this: each request carries a secret that only the database knows.
// A file is never deleted while a court still shows it.

import { createClient } from 'npm:@supabase/supabase-js@2'

const BUCKET = 'court-photos'
const PATH = /^[0-9a-f-]{36}\/[0-9a-f-]{36}\.jpg$/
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

Deno.serve(async (req) => {
  if (req.method !== 'POST') return reply({ error: 'Use POST' }, 405)
  try {
    const expected = await expectedSecret()
    if (!sameSecret(req.headers.get('x-courtlink-secret') ?? '', expected ?? '')) return reply({ error: 'Unauthorized' }, 401)
  } catch (e) {
    console.error('secret lookup failed', e)
    return reply({ error: 'Not ready' }, 503)
  }

  let body: { paths?: unknown }
  try {
    body = await req.json()
  } catch {
    return reply({ error: 'Bad request' }, 400)
  }
  const paths = Array.isArray(body.paths) ? [...new Set(body.paths.filter((p): p is string => typeof p === 'string' && PATH.test(p)))].slice(0, 200) : []
  if (!paths.length) return reply({ removed: 0 })

  const { data: still, error: lookupError } = await supabase.from('court_photos').select('path').in('path', paths)
  if (lookupError) {
    console.error('photo lookup failed', lookupError)
    return reply({ error: 'Lookup failed' }, 500)
  }
  const shown = new Set((still ?? []).map((r: { path: string }) => r.path))
  const gone = paths.filter((p) => !shown.has(p))
  if (!gone.length) return reply({ removed: 0 })

  const { error } = await supabase.storage.from(BUCKET).remove(gone)
  if (error) {
    console.error('storage remove failed', error)
    return reply({ error: 'Remove failed' }, 500)
  }
  return reply({ removed: gone.length })
})
