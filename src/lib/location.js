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

// Short share links (maps.app.goo.gl) hide the location until they're opened, so they can't be read here.
export function isShortMapLink(text) {
  return /(maps\.app\.goo\.gl|goo\.gl\/maps)/i.test(String(text || ''))
}

export function formatLocation([lng, lat]) {
  return `${lat.toFixed(5)}, ${lng.toFixed(5)}`
}
