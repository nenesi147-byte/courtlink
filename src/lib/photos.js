import { supabase } from './supabase.js'

// Court photos live in a public Supabase storage folder. Each person can only add files to their own folder.
// A court can have several photos, added by any adult player.
export const PHOTO_BUCKET = 'court-photos'
const MAX_SIDE = 1600
const MAX_INPUT_BYTES = 15 * 1024 * 1024

export function photoUrl(path) {
  if (!path) return null
  return supabase.storage.from(PHOTO_BUCKET).getPublicUrl(path).data.publicUrl
}

function loadImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(url)
      resolve(img)
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('unreadable'))
    }
    img.src = url
  })
}

// Makes a smaller copy of a photo before it's uploaded. That saves mobile data and storage, and the
// copy leaves out the hidden details phones keep in photos, such as where the picture was taken.
export async function shrinkPhoto(file) {
  if (!file || !/^image\//.test(file.type || 'image/')) throw new Error('not-image')
  if (file.size > MAX_INPUT_BYTES) throw new Error('too-big')
  let source
  try {
    source = await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch {
    source = await loadImage(file)
  }
  const width = source.naturalWidth || source.width
  const height = source.naturalHeight || source.height
  if (!width || !height) throw new Error('unreadable')
  const scale = Math.min(1, MAX_SIDE / Math.max(width, height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(width * scale)
  canvas.height = Math.round(height * scale)
  canvas.getContext('2d').drawImage(source, 0, 0, canvas.width, canvas.height)
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.82))
  if (!blob) throw new Error('unreadable')
  return blob
}

export const PHOTO_ERRORS = {
  'not-image': 'That file isn\'t a photo. Pick a JPG, PNG or WebP picture.',
  'too-big': 'That photo is over 15 MB. Pick a smaller one.',
  unreadable: "That photo couldn't be opened. Try a JPG or PNG.",
}

export async function uploadPhoto(userId, blob) {
  const path = `${userId}/${crypto.randomUUID()}.jpg`
  const { error } = await supabase.storage.from(PHOTO_BUCKET).upload(path, blob, { contentType: 'image/jpeg', upsert: false, cacheControl: '31536000' })
  if (error) throw error
  return path
}

// Deletes files that were uploaded but never added to a court, for example when adding them failed.
// Files of photos removed from a court are deleted by the server.
export async function deletePhotos(paths) {
  const list = (paths || []).filter(Boolean)
  if (list.length) await supabase.storage.from(PHOTO_BUCKET).remove(list)
}

// Uploads shrunk photos one by one. If one fails, the ones already uploaded are deleted again.
export async function uploadPhotos(userId, blobs) {
  const paths = []
  try {
    for (const blob of blobs) paths.push(await uploadPhoto(userId, blob))
  } catch (e) {
    await deletePhotos(paths)
    throw e
  }
  return paths
}

// Shrinks picked files one at a time, which keeps phones from running out of memory.
export async function shrinkPhotos(files) {
  const blobs = []
  for (const file of files) blobs.push(await shrinkPhoto(file))
  return blobs
}

export const MAX_PHOTOS_AT_ONCE = 5
export const MAX_PHOTOS_PER_COURT = 12

// A court's photos, in the order they were added: [{ id, path, mine, can_remove }].
export async function loadCourtPhotos(courtId) {
  const { data, error } = await supabase.rpc('list_court_photos', { p_court: courtId })
  if (error) throw error
  return data || []
}
