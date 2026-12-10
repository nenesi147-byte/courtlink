import { useEffect, useState, useSyncExternalStore } from 'react'
import { supabase } from './supabase.js'

// Profile photos.
//
// Adults' photos are public, like their profiles, and sit in a public folder. Teens' photos sit in a private
// folder: the server only hands them to the teen, the pioneers of the teen's court and admins. A photo is a
// small square JPG made on the phone, with the hidden details phones keep in photos left out.
export const ADULT_BUCKET = 'profile-photos'
export const TEEN_BUCKET = 'teen-profile-photos'
export const AVATAR_SIDE = 480

export const avatarBucket = (teen) => (teen ? TEEN_BUCKET : ADULT_BUCKET)

// The letters shown when there is no photo: "john_doe" gives "JD".
export function initialsOf(name = '') {
  return name
    .split(/[\s._]+/)
    .filter(Boolean)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()
}

export function publicAvatarUrl(path) {
  if (!path) return null
  return supabase.storage.from(ADULT_BUCKET).getPublicUrl(path).data.publicUrl
}

// ---------- Private (teen) photos ----------
// The server gives a short lived link to people allowed to see the photo. Links are reused until
// shortly before they run out, so a list of people asks once.
const LINK_SECONDS = 3600
const links = new Map() // path -> { url, until } | { wait: Promise }

export function privateAvatarUrl(path) {
  if (!path) return Promise.resolve(null)
  const hit = links.get(path)
  if (hit?.url && hit.until > Date.now()) return Promise.resolve(hit.url)
  if (hit?.wait) return hit.wait
  const wait = supabase.storage
    .from(TEEN_BUCKET)
    .createSignedUrl(path, LINK_SECONDS)
    .then(({ data, error }) => {
      const url = error ? null : data?.signedUrl || null
      // A refusal is remembered for a minute, so a list of people doesn't keep asking.
      links.set(path, { url, until: Date.now() + (url ? (LINK_SECONDS - 300) * 1000 : 60 * 1000) })
      return url
    })
    .catch(() => {
      links.delete(path)
      return null
    })
  links.set(path, { wait })
  return wait
}

// ---------- Who has which photo ----------
// Lists of players (chats, games, reviews, search) mostly carry a name and an id. Instead of every list
// fetching photos its own way, the app keeps one small table of "this player's photo is X" and fills it
// in batches. Only adults can be looked up this way: the server never lists a teen's profile to others.
const FRESH_MS = 5 * 60 * 1000
const RETRY_MS = 30 * 1000
const known = new Map() // id -> { path: string | null, at: number }
const wanted = new Set()
const listeners = new Set()
let timer = null
let failedAt = 0

const tell = () => listeners.forEach((fn) => fn())
const subscribe = (fn) => {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

async function fetchWanted() {
  timer = null
  const ids = [...wanted]
  wanted.clear()
  if (!ids.length) return
  try {
    for (let i = 0; i < ids.length; i += 100) {
      const part = ids.slice(i, i + 100)
      const { data, error } = await supabase.from('profiles').select('id, photo_path').in('id', part)
      if (error) throw error
      const found = new Map((data || []).map((row) => [row.id, row.photo_path || null]))
      const at = Date.now()
      for (const id of part) known.set(id, { path: found.get(id) ?? null, at })
    }
    tell()
  } catch {
    failedAt = Date.now()
  }
}

function want(id) {
  if (!id || wanted.has(id)) return
  const hit = known.get(id)
  if (hit && Date.now() - hit.at < FRESH_MS) return
  if (Date.now() - failedAt < RETRY_MS) return
  wanted.add(id)
  if (!timer) timer = setTimeout(fetchWanted, 40)
}

// Records a photo the app already knows, for example your own right after changing it.
export function rememberPhoto(id, path) {
  if (!id) return
  known.set(id, { path: path || null, at: Date.now() })
  tell()
}

export function forgetPhotos() {
  known.clear()
  links.clear()
  tell()
}

// The address of a player's photo, or null when there is none (or it isn't yours to see).
// `given` is the photo's path when the caller already has it (null for "no photo"); leave it undefined
// to have it looked up from the player's id.
export function useAvatarUrl({ id, given, teen = false }) {
  const looked = useSyncExternalStore(
    subscribe,
    () => (given === undefined && id ? known.get(id)?.path : undefined),
    () => undefined,
  )
  useEffect(() => {
    if (given === undefined && id) want(id)
  }, [id, given])

  const path = given === undefined ? looked || null : given || null
  const [privateUrl, setPrivateUrl] = useState(null)
  useEffect(() => {
    setPrivateUrl(null)
    if (!teen || !path) return
    let stop = false
    privateAvatarUrl(path).then((url) => !stop && setPrivateUrl(url))
    return () => {
      stop = true
    }
  }, [teen, path])

  if (!path) return null
  return teen ? privateUrl : publicAvatarUrl(path)
}

// ---------- Changing your own photo ----------

export const AVATAR_ERRORS = {
  'not-image': "That file isn't a photo. Pick a JPG, PNG or WebP picture.",
  'too-big': 'That photo is over 15 MB. Pick a smaller one.',
  unreadable: "That photo couldn't be opened. Try a JPG or PNG.",
}
const MAX_INPUT_BYTES = 15 * 1024 * 1024

export function checkPicked(file) {
  if (!file || !/^image\//.test(file.type || 'image/')) return 'not-image'
  if (file.size > MAX_INPUT_BYTES) return 'too-big'
  return null
}

// Clears out your earlier uploads that are no longer your photo. The server refuses to delete a file
// that is still in use, so this can only remove leftovers.
async function clearLeftovers(bucket, userId, keep) {
  try {
    const { data } = await supabase.storage.from(bucket).list(userId, { limit: 20 })
    const old = (data || []).map((f) => `${userId}/${f.name}`).filter((p) => p !== keep)
    if (old.length) await supabase.storage.from(bucket).remove(old)
  } catch {
    // The server clears leftovers once a day as well.
  }
}

export async function saveAvatar(userId, teen, blob, currentPath) {
  const bucket = avatarBucket(teen)
  await clearLeftovers(bucket, userId, currentPath || null)
  const path = `${userId}/${crypto.randomUUID()}.jpg`
  const { error } = await supabase.storage.from(bucket).upload(path, blob, { contentType: 'image/jpeg', upsert: false, cacheControl: '31536000' })
  if (error) throw error
  const { error: setError } = await supabase.rpc('set_profile_photo', { p_path: path })
  if (setError) {
    await supabase.storage.from(bucket).remove([path]).catch(() => {})
    throw setError
  }
  rememberPhoto(userId, teen ? null : path)
  return path
}

export async function removeAvatar(userId) {
  const { error } = await supabase.rpc('remove_profile_photo')
  if (error) throw error
  rememberPhoto(userId, null)
}
