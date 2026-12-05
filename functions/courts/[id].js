// Link previews for shared courts. When a court link is pasted into WhatsApp or another app,
// that app reads the page's title, description and picture. This fills them in with the
// court's public details only: its name and area, and whether it has a pioneer to join.
// No member names. If anything goes wrong, the normal page is sent unchanged.

const SUPABASE_URL = 'https://udgaplnomqetrbbrseht.supabase.co'
const PUBLIC_KEY = 'sb_publishable_JVkHTFVR4E1E1VGx6Tc5MQ_8Lfekf1H'
const FIELDS = 'name,area,city:cities(name),region:regions(name)'

async function getJson(url, init = {}) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 2500)
  try {
    const res = await fetch(url, {
      ...init,
      headers: { apikey: PUBLIC_KEY, accept: 'application/json', 'content-type': 'application/json' },
      signal: controller.signal,
    })
    return res.ok ? res.json() : null
  } finally {
    clearTimeout(timer)
  }
}

export function describeCourt(court, people) {
  if (!court?.name) return null
  const place = court.city?.name || court.region?.name || ''
  const where = [court.area, place].filter(Boolean).join(', ')
  const members = people?.members?.length || 0
  const total = members + (people?.younger_members || 0)
  if (people?.pioneer) {
    return {
      title: `Join ${court.name} on CourtLink`,
      description: `${court.name}${where ? `, ${where}` : ''}. ${total} ${total === 1 ? 'member' : 'members'}. See the court's pickup games and ask to join its community.`,
    }
  }
  return {
    title: `${court.name} on CourtLink`,
    description: `${court.name}${where ? `, ${where}` : ''}. See pickup basketball games here on CourtLink.`,
  }
}

export async function onRequestGet({ request, params, env }) {
  const url = new URL(request.url)
  const page = await env.ASSETS.fetch(new URL('/', url))
  const id = String(params.id || '')
  if (!/^[A-Za-z0-9_-]{1,60}$/.test(id) || !page.ok) return page

  let tags = null
  try {
    const base = env.SUPABASE_URL || SUPABASE_URL
    const [rows, people] = await Promise.all([
      getJson(`${base}/rest/v1/courts?id=eq.${encodeURIComponent(id)}&select=${FIELDS}`),
      getJson(`${base}/rest/v1/rpc/court_people`, { method: 'POST', body: JSON.stringify({ p_court: id }) }),
    ])
    tags = Array.isArray(rows) && rows[0] ? describeCourt(rows[0], people) : null
  } catch {
    tags = null
  }
  if (!tags) return page

  const pageUrl = `${url.origin}/courts/${id}`
  const set = (selector, value) => ({ element: (el) => el.setAttribute('content', value) })
  const out = new HTMLRewriter()
    .on('title', { element: (el) => el.setInnerContent(`${tags.title} · CourtLink`) })
    .on('meta[name="description"]', set('', tags.description))
    .on('meta[property="og:title"]', set('', tags.title))
    .on('meta[property="og:description"]', set('', tags.description))
    .on('meta[property="og:url"]', set('', pageUrl))
    .on('meta[property="og:image"]', set('', `${url.origin}/share-card.png`))
    .on('meta[name="twitter:title"]', set('', tags.title))
    .on('meta[name="twitter:description"]', set('', tags.description))
    .transform(page)
  const headers = new Headers(out.headers)
  headers.set('cache-control', 'public, max-age=60')
  return new Response(out.body, { status: 200, headers })
}
