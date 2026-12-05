import { supabase } from './supabase.js'

// Where chat photos are kept. They live in a private Supabase storage folder,
// chat-photos/<chat>/<sender>/<photo>.jpg, that only the two people in the chat (and CourtLink's
// reviewers) can open, through links that stop working after an hour.
//
// To move chat photos to Cloudflare R2 later, this file and the remove-photos function are the
// two places that change. Nothing else in the site knows where photos are stored.

export const CHAT_PHOTO_BUCKET = 'chat-photos'
export const MAX_CHAT_PHOTOS = 4
const LINK_SECONDS = 60 * 60
const RENEW_BEFORE_MS = 5 * 60 * 1000

// Uploads shrunk photos one by one into your folder in this chat. If one fails, the ones
// already uploaded are deleted again.
export async function uploadChatPhotos(chatId, userId, blobs) {
  const paths = []
  try {
    for (const blob of blobs) {
      const path = `${chatId}/${userId}/${crypto.randomUUID()}.jpg`
      const { error } = await supabase.storage.from(CHAT_PHOTO_BUCKET).upload(path, blob, { contentType: 'image/jpeg', upsert: false })
      if (error) throw error
      paths.push(path)
    }
  } catch (e) {
    await removeUnsentPhotos(paths)
    throw e
  }
  return paths
}

// Deletes photos you uploaded that didn't end up in a message. Anything left over is cleared by
// the server after a day anyway.
export async function removeUnsentPhotos(paths) {
  const list = (paths || []).filter(Boolean)
  if (list.length) await supabase.storage.from(CHAT_PHOTO_BUCKET).remove(list)
}

// Links that let this browser show photos for the next hour, made in batches and reused.
const links = new Map()

export function cachedPhotoLink(path) {
  const hit = links.get(path)
  return hit && hit.until - Date.now() > RENEW_BEFORE_MS ? hit.url : null
}

export function forgetPhotoLink(path) {
  links.delete(path)
}

export async function photoLinks(paths) {
  const wanted = [...new Set((paths || []).filter((p) => p && !cachedPhotoLink(p)))]
  for (let i = 0; i < wanted.length; i += 100) {
    const batch = wanted.slice(i, i + 100)
    const { data, error } = await supabase.storage.from(CHAT_PHOTO_BUCKET).createSignedUrls(batch, LINK_SECONDS)
    if (error) continue
    const until = Date.now() + LINK_SECONDS * 1000
    for (const row of data || []) {
      if (row.signedUrl && !row.error) links.set(row.path, { url: row.signedUrl, until })
    }
  }
  return Object.fromEntries((paths || []).map((p) => [p, cachedPhotoLink(p)]))
}

// How many more photos you can send today (30, or 5 in an account's first day).
export async function photosLeftToday() {
  const { data, error } = await supabase.rpc('photos_left_today')
  return error ? null : data
}
