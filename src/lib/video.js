// Getting a video ready to send in a chat. A clip straight from a phone camera is 40 to 60 MB for half a
// minute, far too heavy to store for free, so it's shrunk here in the browser first: at most 720p, about
// 1.4 megabits a second, which makes 30 seconds roughly 5 MB. Nothing leaves the phone until after this,
// and what leaves is then locked (see chatMedia.js).
//
// The shrinking uses the browser's own video encoder through Mediabunny. This file is only loaded when
// someone picks a video (the chat imports it on demand), so it adds nothing to the first page load. A
// browser that can't encode sends the original if it's already small enough, and otherwise says so plainly.
import { ALL_FORMATS, BlobSource, BufferTarget, CanvasSink, Conversion, Input, Mp4OutputFormat, Output } from 'mediabunny'

export const MAX_VIDEO_SECONDS = 60
// The most a shrunk video may weigh. The bitrate below keeps a full minute under this.
export const MAX_VIDEO_BYTES = 12 * 1024 * 1024
// The largest file worth trying to read at all (a few minutes of 4K).
export const MAX_VIDEO_PICK_BYTES = 600 * 1024 * 1024

const LONG_SIDE = 1280
const SHORT_SIDE = 720
const VIDEO_BITS = 1_400_000
const AUDIO_BITS = 64_000
// What a phone's own sound track usually weighs, allowed for when it's kept as it is.
const KEPT_AUDIO_BITS = 192_000
// A full minute at this many bits fits the size limit with room to spare.
const BUDGET_BITS = 9 * 1024 * 1024 * 8
const POSTER_SIDE = 480

// Problems the person can do something about. `message` is ready to show.
export class VideoProblem extends Error {
  constructor(message) {
    super(message)
    this.name = 'VideoProblem'
  }
}

export const TOO_LONG = `Videos can be up to ${MAX_VIDEO_SECONDS} seconds. Trim it in your gallery and try again.`
const CANT_READ = "That video couldn't be opened. Try a different one."
const CANT_SHRINK = "This browser can't shrink that video. Try a shorter clip, or update your browser."

// The size a frame is shrunk to: inside 1280 by 720 (or 720 by 1280 for upright video), never enlarged,
// and even numbers because encoders need them.
export function fitSize(width, height) {
  const long = Math.max(width, height)
  const short = Math.min(width, height)
  const scale = Math.min(1, LONG_SIDE / long, SHORT_SIDE / short)
  const even = (n) => Math.max(2, Math.round((n * scale) / 2) * 2)
  return { width: even(width), height: even(height) }
}

async function posterOf(track, at) {
  const scale = Math.min(1, POSTER_SIDE / Math.max(track.displayWidth, track.displayHeight))
  const sink = new CanvasSink(track, {
    width: Math.max(2, Math.round(track.displayWidth * scale)),
    height: Math.max(2, Math.round(track.displayHeight * scale)),
    fit: 'fill',
  })
  const frame = await sink.getCanvas(at)
  if (!frame) return null
  const canvas = frame.canvas
  if (canvas.convertToBlob) return canvas.convertToBlob({ type: 'image/jpeg', quality: 0.7 })
  return new Promise((done) => canvas.toBlob(done, 'image/jpeg', 0.7))
}

// Shrinks a picked video. Returns { blob, width, height, duration, poster }, where poster is a small
// still picture (or null if one couldn't be made). onProgress gets a number from 0 to 1.
export async function shrinkVideo(file, { onProgress } = {}) {
  if (!file || file.size === 0) throw new VideoProblem(CANT_READ)
  if (file.size > MAX_VIDEO_PICK_BYTES) throw new VideoProblem(TOO_LONG)

  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS })
  let track
  let duration
  try {
    track = await input.getPrimaryVideoTrack()
    duration = await input.computeDuration()
  } catch {
    throw new VideoProblem(CANT_READ)
  }
  if (!track || !(duration > 0)) throw new VideoProblem(CANT_READ)
  if (duration > MAX_VIDEO_SECONDS + 0.5) throw new VideoProblem(TOO_LONG)

  const size = fitSize(track.displayWidth, track.displayHeight)
  const first = await track.getFirstTimestamp().catch(() => 0)
  const poster = await posterOf(track, Math.max(first, 0) + Math.min(0.2, duration / 2)).catch(() => null)

  const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() })
  const conversion = await Conversion.init({
    input,
    output,
    tracks: 'primary',
    video: {
      ...size,
      fit: 'fill',
      codec: 'avc',
      frameRate: 30,
      bitrate: Math.round(Math.min(VIDEO_BITS, BUDGET_BITS / duration - KEPT_AUDIO_BITS)),
      keyFrameInterval: 2,
    },
    // Phone cameras record AAC sound, which is already light and plays everywhere, so it's kept exactly
    // as it is. Any other kind is re-encoded to whatever this browser can make.
    audio: (sound) => (sound.codec === 'aac' ? {} : { bitrate: AUDIO_BITS }),
    showWarnings: false,
  })

  const videoKept = conversion.isValid && !conversion.discardedTracks.some((d) => d.track?.type === 'video')
  if (!videoKept) {
    // No encoder here. A clip that's already small can go as it is.
    if (file.size <= MAX_VIDEO_BYTES && /^video\/(mp4|quicktime|webm)$/.test(file.type || '')) {
      return { blob: file, width: track.displayWidth, height: track.displayHeight, duration, poster, type: file.type }
    }
    throw new VideoProblem(CANT_SHRINK)
  }

  if (onProgress) conversion.onProgress = (p) => onProgress(Math.min(1, Math.max(0, p)))
  try {
    await conversion.execute()
  } catch {
    throw new VideoProblem(CANT_SHRINK)
  }
  const blob = new Blob([output.target.buffer], { type: 'video/mp4' })
  if (blob.size > MAX_VIDEO_BYTES) throw new VideoProblem(CANT_SHRINK)
  // A phone that can't encode sound still sends the picture. Say whether sound made it.
  const silent = conversion.discardedTracks.some((d) => d.track?.type === 'audio')
  return { blob, ...size, duration, poster, type: 'video/mp4', silent }
}
