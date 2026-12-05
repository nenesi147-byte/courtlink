// Remembers, for this browser tab only, which court invite someone opened before signing up,
// so they can be taken back to that court afterwards. Cleared as soon as it's used.
const KEY = 'courtlink-invite'

export function rememberInvite(courtId) {
  try {
    sessionStorage.setItem(KEY, courtId)
  } catch {
    // Not available: they can find the court again themselves.
  }
}

export function takeInvite() {
  try {
    const id = sessionStorage.getItem(KEY)
    sessionStorage.removeItem(KEY)
    return id && /^[A-Za-z0-9_-]{1,60}$/.test(id) ? id : null
  } catch {
    return null
  }
}
