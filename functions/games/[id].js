// Link previews for shared games. When a game link is pasted into WhatsApp or another app,
// that app reads the page's title, description and picture. This fills them in with the
// game's public details only: format, time, court, cost, open spots and who can join.
// No names, no chats. If anything goes wrong, the normal page is sent unchanged.

const SUPABASE_URL = 'https://udgaplnomqetrbbrseht.supabase.co'
const PUBLIC_KEY = 'sb_publishable_JVkHTFVR4E1E1VGx6Tc5MQ_8Lfekf1H'
const FIELDS =
  'format,skill,starts_at,cost_label,spots_total,spots_filled,age_rule,status,court:courts(name,area,city:cities(name,timezone),region:regions(name,timezone))'

const COURT_FIELDS = 'name,area,city:cities(name,timezone),region:regions(name,timezone)'

async function getJson(url, init, signal) {
  const res = await fetch(url, { ...init, headers: { apikey: PUBLIC_KEY, accept: 'application/json', ...(init?.headers || {}) }, signal })
  return res.ok ? res.json() : null
}

// A public game comes straight from the list. A private one isn't in any list, but whoever has its link
// can open it, so its preview is built the same way, from its link.
export async function loadGame(base, id) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 2500)
  try {
    const rows = await getJson(`${base}/rest/v1/games?id=eq.${encodeURIComponent(id)}&select=${FIELDS}`, {}, controller.signal)
    if (Array.isArray(rows) && rows[0]) return rows[0]
    const game = await getJson(
      `${base}/rest/v1/rpc/game_by_link`,
      { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ p_id: id }) },
      controller.signal
    )
    if (!game || !game.court_id) return null
    const courts = await getJson(`${base}/rest/v1/courts?id=eq.${encodeURIComponent(game.court_id)}&select=${COURT_FIELDS}`, {}, controller.signal)
    return Array.isArray(courts) && courts[0] ? { ...game, court: courts[0] } : null
  } finally {
    clearTimeout(timer)
  }
}

export function describeGame(game, now = new Date()) {
  const court = game.court
  // A court is in a state, and maybe a city.
  const place = court?.city || court?.region
  const start = new Date(game.starts_at)
  if (!court || !place || game.status !== 'open' || !(start > now)) return null
  const zone = place.timezone || 'UTC'
  const day = start.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: zone })
  const time = start.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: zone })
  const open = game.spots_total - game.spots_filled
  const spots = open > 0 ? `${open} ${open === 1 ? 'spot' : 'spots'} open` : 'Full'
  const ages = game.age_rule === '13plus' ? 'Open to 13 and over' : 'Adults only'
  return {
    title: `${game.format} basketball, ${day}, ${time}`,
    description: `${court.name}, ${court.area}, ${place.name}. ${game.skill}. ${game.cost_label}. ${spots}. ${ages}. Ask to join on CourtLink.`,
  }
}

export async function onRequestGet({ request, params, env }) {
  const url = new URL(request.url)
  const page = await env.ASSETS.fetch(new URL('/', url))
  const id = String(params.id || '')
  if (!/^[A-Za-z0-9_-]{1,40}$/.test(id) || !page.ok) return page

  let tags = null
  try {
    const game = await loadGame(env.SUPABASE_URL || SUPABASE_URL, id)
    tags = game ? describeGame(game) : null
  } catch {
    tags = null
  }
  if (!tags) return page

  const pageUrl = `${url.origin}/games/${id}`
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
