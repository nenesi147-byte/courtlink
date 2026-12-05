// Reads a Google Maps share link (maps.app.goo.gl) and returns the spot it points to.
// Short links hide the location until they're opened, so the browser can't read them itself.
// Only Google addresses are ever followed, so this can't be used to fetch other sites.
import { parseLocation } from '../../src/lib/location.js'

const START = /^(maps\.app\.goo\.gl|goo\.gl)$/i
const GOOGLE = /^(maps\.app\.goo\.gl|goo\.gl|(www\.|maps\.|consent\.)?google\.[a-z]{2,3}(\.[a-z]{2})?)$/i
const MAX_HOPS = 5

function reply(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': status === 200 ? 'public, max-age=86400' : 'no-store',
    },
  })
}

export async function onRequestGet({ request }) {
  const raw = (new URL(request.url).searchParams.get('url') || '').trim().slice(0, 500)
  let url
  try {
    url = new URL(raw)
  } catch {
    return reply({ error: 'not_a_link' }, 400)
  }
  if (url.protocol !== 'https:' || !START.test(url.hostname)) return reply({ error: 'not_a_short_link' }, 400)

  for (let hop = 0; hop < MAX_HOPS; hop++) {
    const spot = parseLocation(url.href)
    if (spot) return reply({ lng: spot[0], lat: spot[1] })
    if (url.protocol !== 'https:' || !GOOGLE.test(url.hostname)) break

    let res
    try {
      res = await fetch(url.href, { redirect: 'manual', headers: { 'user-agent': 'Mozilla/5.0 (compatible; CourtLink)' } })
    } catch {
      return reply({ error: 'unreachable' }, 502)
    }
    const next = res.headers.get('location')
    if (!next) break
    url = new URL(next, url)
    // Google's cookie page keeps the real address in "continue".
    if (/^consent\./i.test(url.hostname) && url.searchParams.get('continue')) {
      try {
        url = new URL(url.searchParams.get('continue'))
      } catch {
        break
      }
    }
  }
  return reply({ error: 'no_location' }, 404)
}
