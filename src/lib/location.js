// Helpers for court locations. Locations are [longitude, latitude], the order maps use.

// Straight-line distance in metres.
export function metresBetween([lng1, lat1], [lng2, lat2]) {
  const rad = (d) => (d * Math.PI) / 180
  const a = Math.sin(rad(lat2 - lat1) / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lng2 - lng1) / 2) ** 2
  return 6371000 * 2 * Math.asin(Math.sqrt(a))
}

const NUM = '(-?\\d{1,3}(?:\\.\\d+)?)'
// Most specific first: a place pin beats the middle of the map view.
const PATTERNS = [
  new RegExp(`!3d${NUM}!4d${NUM}`),
  new RegExp(`[?&](?:q|query|ll|destination)=${NUM}(?:,|%2C)\\s*${NUM}`, 'i'),
  new RegExp(`[?&]mlat=${NUM}&mlon=${NUM}`, 'i'),
  new RegExp(`@${NUM},${NUM}`),
  new RegExp(`#map=\\d+(?:\\.\\d+)?/${NUM}/${NUM}`),
  new RegExp(`^\\s*${NUM}\\s*[,\\s]\\s*${NUM}\\s*$`),
]

// Reads "9.0653, 7.4903" or a Google Maps or OpenStreetMap link. Returns [lng, lat], or null.
export function parseLocation(text) {
  const value = String(text || '').trim()
  for (const re of PATTERNS) {
    const m = value.match(re)
    if (!m) continue
    const lat = Number(m[1])
    const lng = Number(m[2])
    if (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) return [lng, lat]
  }
  return null
}

// Short share links (maps.app.goo.gl) hide the location until they're opened.
// Pulls the link out of pasted text, which often has the place name in front of it.
export function findShortMapLink(text) {
  const m = String(text || '').match(/https:\/\/(?:maps\.app\.goo\.gl|goo\.gl\/maps)\/[A-Za-z0-9_\-/?=&.]+/i)
  return m ? m[0] : null
}

// Asks CourtLink's server to open a short link and read the spot. Returns [lng, lat], or null.
export async function readShortMapLink(link) {
  try {
    const res = await fetch(`/api/map-link?url=${encodeURIComponent(link)}`)
    if (!res.ok) return null
    const body = await res.json()
    const lng = Number(body.lng)
    const lat = Number(body.lat)
    return Number.isFinite(lng) && Number.isFinite(lat) ? [lng, lat] : null
  } catch {
    return null
  }
}

// Court names are names, not links.
export function looksLikeLink(text) {
  return /(https?:\/\/|www\.|goo\.gl|\.com\/)/i.test(String(text || ''))
}

export function formatLocation([lng, lat]) {
  return `${lat.toFixed(5)}, ${lng.toFixed(5)}`
}
