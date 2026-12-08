import { supabase } from './supabase.js'
import { openPhoto, sealPhoto } from './e2ee.js'
import { discardMedia, isMediaPath, mediaLinks, mediaStatus, uploadMedia } from './chatMedia.js'

// Where chat photos are kept. They live in a private Supabase storage folder,
// chat-photos/<chat>/<sender>/<photo>.bin, that only the two people in the chat (and CourtLink's
// reviewers) can download, through links that stop working after an hour.
//
// Photos are end to end encrypted: each one is locked in the browser with its own key before it's
// uploaded, and that key travels inside the encrypted message. CourtLink only ever stores the
// locked file. Photos sent before encryption started are plain .jpg files and still open as before.
//
// Once the larger store in chatMedia.js is set up, new photos go there instead (their paths start with
// m/), and photos already sent stay where they are. This file sends each path to the right place, so
// nothing else in the site knows where photos are stored.

export const CHAT_PHOTO_BUCKET = 'chat-photos'
export const MAX_CHAT_PHOTOS = 4
const LINK_SECONDS = 60 * 60
const RENEW_BEFORE_MS = 5 * 60 * 1000

// Locks and uploads shrunk photos one by one into your folder in this chat. Returns each photo's
// path and key. If one fails, the ones already uploaded are deleted again.
export async function uploadChatPhotos(chatId, userId, blobs) {
  const done = []
  const store = await mediaStatus()
  try {
    for (const blob of blobs) {
      if (store.ready) {
        done.push(await uploadMedia(chatId, 'photo', blob))
        continue
      }
      const locked = await sealPhoto(blob)
      const path = `${chatId}/${userId}/${crypto.randomUUID()}.bin`
      const { error } = await supabase.storage.from(CHAT_PHOTO_BUCKET).upload(path, locked.blob, { contentType: 'application/octet-stream', upsert: false })
      if (error) throw error
      done.push({ path, k: locked.k, iv: locked.iv })
    }
  } catch (e) {
    await removeUnsentPhotos(done.map((x) => x.path))
    throw e
  }
  return done
}

// Deletes photos you uploaded that didn't end up in a message. Anything left over is cleared by
// the server after a day anyway.
export async function removeUnsentPhotos(paths) {
  const all = (paths || []).filter(Boolean)
  await discardMedia(all)
  const list = all.filter((p) => !isMediaPath(p))
  if (list.length) await supabase.storage.from(CHAT_PHOTO_BUCKET).remove(list)
}

// Links that let this browser download photos for the next hour, made in batches and reused.
const links = new Map()

export function cachedPhotoLink(path) {
  const opened = unlocked.get(path)
  if (opened) return opened
  // A download link to an encrypted photo would only show scrambled bytes.
  if (path.endsWith('.bin')) return null
  const hit = links.get(path)
  return hit && hit.until - Date.now() > RENEW_BEFORE_MS ? hit.url : null
}

export function forgetPhotoLink(path) {
  links.delete(path)
}

async function signedLinks(paths) {
  const now = Date.now()
  for (const p of paths) {
    const hit = links.get(p)
    if (hit && hit.until - now <= RENEW_BEFORE_MS) links.delete(p)
  }
  const missing = [...new Set((paths || []).filter((p) => p && !links.has(p)))]
  const wanted = missing.filter((p) => !isMediaPath(p))
  const elsewhere = missing.filter(isMediaPath)
  for (let i = 0; i < elsewhere.length; i += 100) {
    const found = await mediaLinks(elsewhere.slice(i, i + 100)).catch(() => ({}))
    const until = Date.now() + LINK_SECONDS * 1000
    for (const [path, url] of Object.entries(found)) links.set(path, { url, until })
  }
  for (let i = 0; i < wanted.length; i += 100) {
    const batch = wanted.slice(i, i + 100)
    const { data, error } = await supabase.storage.from(CHAT_PHOTO_BUCKET).createSignedUrls(batch, LINK_SECONDS)
    if (error) continue
    const until = Date.now() + LINK_SECONDS * 1000
    for (const row of data || []) {
      if (row.signedUrl && !row.error) links.set(row.path, { url: row.signedUrl, until })
    }
  }
}

// Opened photos, kept in memory for this visit as links the browser made itself.
const unlocked = new Map()
const opening = new Map()

// Shows your own photo straight away from the copy already in the browser.
export function rememberOpenedPhoto(path, url) {
  unlocked.set(path, url)
}

async function openOne(path, key) {
  if (unlocked.has(path)) return unlocked.get(path)
  if (!opening.has(path)) {
    const job = (async () => {
      const link = links.get(path)?.url
      if (!link) return null
      const res = await fetch(link)
      if (!res.ok) {
        links.delete(path)
        return null
      }
      const blob = await openPhoto(await res.arrayBuffer(), key.k, key.iv)
      const url = URL.createObjectURL(blob)
      unlocked.set(path, url)
      return url
    })()
      .catch(() => null)
      .finally(() => opening.delete(path))
    opening.set(path, job)
  }
  return opening.get(path)
}

// What to show for each photo: an opened copy for encrypted photos (keys: { path: { k, iv } }),
// or a download link for older plain ones. A photo that can't be shown is left out.
export async function photoLinks(paths, keys = {}) {
  const list = [...new Set((paths || []).filter(Boolean))]
  const need = list.filter((p) => !unlocked.has(p) && (keys[p] || (!p.endsWith('.bin') && !cachedPhotoLink(p))))
  await signedLinks(need)
  const out = {}
  await Promise.all(
    list.map(async (p) => {
      if (keys[p]) out[p] = await openOne(p, keys[p])
      else if (p.endsWith('.bin')) out[p] = unlocked.get(p) || null
      else out[p] = cachedPhotoLink(p)
    }),
  )
  return out
}

// How many more photos you can send today (30, or 5 in an account's first day).
export async function photosLeftToday() {
  const { data, error } = await supabase.rpc('photos_left_today')
  return error ? null : data
}
