// The store for chat videos, and for chat photos once it's switched on. Files live in a private bucket
// outside Supabase (10 GB free, where Supabase's own storage has 1 GB), under
// m/<chat>/<sender>/<file>. Nothing here is public: the `chat-media` function checks that you're in the
// chat, then hands this browser a link that works for a short time, to upload one file or to download
// some. Every file is locked in the browser first (see e2ee.js), so the store only holds scrambled bytes.
//
// Until the store is set up on the server, `mediaStatus()` says it isn't ready, and the chat carries on
// exactly as before: photos go to Supabase storage and there's no video button.
import { supabase } from './supabase.js'
import { openBlob, sealPhoto } from './e2ee.js'

export const isMediaPath = (path) => typeof path === 'string' && path.startsWith('m/')

const NOT_READY = { ready: false, videos: false }
let status = null
let statusAt = 0

// { ready, videos }: whether the store is set up, and whether videos can be sent right now (they pause
// when the free space is nearly used). Asked at most every few minutes.
export async function mediaStatus() {
  if (status && Date.now() - statusAt < 5 * 60 * 1000) return status
  const { data, error } = await supabase.rpc('chat_media_status')
  status = error || !data ? NOT_READY : { ready: Boolean(data.ready), videos: Boolean(data.ready && data.videos) }
  statusAt = Date.now()
  return status
}

// A problem with words ready to show, such as a daily limit.
export class MediaProblem extends Error {}

async function ask(body) {
  const { data, error } = await supabase.functions.invoke('chat-media', { body })
  if (!error) return data
  let message = ''
  try {
    message = (await error.context.json()).error || ''
  } catch {
    // no readable reason came back
  }
  if (message) throw new MediaProblem(message)
  throw error
}

function put(url, headers, blob, onProgress) {
  return new Promise((done, fail) => {
    const xhr = new XMLHttpRequest()
    xhr.open('PUT', url)
    for (const [name, value] of Object.entries(headers || {})) xhr.setRequestHeader(name, value)
    if (onProgress) xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total)
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? done() : fail(new Error(`upload ${xhr.status}`)))
    xhr.onerror = () => fail(new Error('upload failed'))
    xhr.send(blob)
  })
}

// Locks one file and uploads it. kind is 'photo', 'poster' (a video's still picture) or 'video'.
// Returns its path and key.
export async function uploadMedia(chatId, kind, blob, onProgress) {
  const locked = await sealPhoto(blob)
  const ticket = await ask({ action: 'upload', conversation: chatId, kind, bytes: locked.blob.size })
  await put(ticket.url, ticket.headers, locked.blob, onProgress)
  return { path: ticket.path, k: locked.k, iv: locked.iv }
}

// Short lived download links for files in chats you're in: { path: url }.
export async function mediaLinks(paths) {
  const list = [...new Set((paths || []).filter(isMediaPath))]
  if (!list.length) return {}
  const data = await ask({ action: 'links', paths: list })
  return data?.links || {}
}

// Removes files you uploaded that didn't end up in a message.
export async function discardMedia(paths) {
  const list = (paths || []).filter(isMediaPath)
  if (list.length) await ask({ action: 'discard', paths: list }).catch(() => {})
}

// Opened videos, kept for this visit. A video is only downloaded when someone presses play.
const opened = new Map()
const opening = new Map()

export const openedVideo = (path) => opened.get(path) || null

// Shows your own video straight away from the copy already in the browser.
export function rememberOpenedVideo(path, url) {
  opened.set(path, url)
}

// Downloads and unlocks a video: { path, k, iv, type }. Returns a link the browser can play.
export function openVideo(video, onProgress) {
  if (opened.has(video.path)) return Promise.resolve(opened.get(video.path))
  if (!opening.has(video.path)) {
    const job = (async () => {
      const link = (await mediaLinks([video.path]))[video.path]
      if (!link) throw new Error('no link')
      const res = await fetch(link)
      if (!res.ok) throw new Error(`download ${res.status}`)
      const total = Number(res.headers.get('content-length')) || 0
      let buffer
      if (res.body && total && onProgress) {
        const reader = res.body.getReader()
        const bytes = new Uint8Array(total)
        let got = 0
        for (;;) {
          const { done, value } = await reader.read()
          if (done) break
          bytes.set(value, got)
          got += value.length
          onProgress(got / total)
        }
        buffer = bytes.buffer
      } else {
        buffer = await res.arrayBuffer()
      }
      const blob = await openBlob(buffer, video.k, video.iv, video.type === 'video/webm' ? 'video/webm' : 'video/mp4')
      const url = URL.createObjectURL(blob)
      opened.set(video.path, url)
      return url
    })().finally(() => opening.delete(video.path))
    opening.set(video.path, job)
  }
  return opening.get(video.path)
}
