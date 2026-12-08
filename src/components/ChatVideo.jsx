// A video in a chat bubble. It shows the still picture that came with the message and a play button.
// The video itself is only downloaded and unlocked when someone presses play, so opening a chat never
// spends data on videos nobody watches.
import { useState } from 'react'
import { openVideo, openedVideo } from '../lib/chatMedia.js'

export function clock(seconds) {
  const s = Math.max(0, Math.round(seconds || 0))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

const PlayIcon = () => (
  <svg width="26" height="26" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M8 5.5v13l11-6.5z" fill="currentColor" />
  </svg>
)

export default function ChatVideo({ video, poster, who }) {
  const [url, setUrl] = useState(() => openedVideo(video.path))
  const [playing, setPlaying] = useState(false)
  const [progress, setProgress] = useState(null)
  const [failed, setFailed] = useState(false)
  const upright = video.h > video.w
  const shape = video.w && video.h ? { aspectRatio: `${video.w} / ${video.h}` } : undefined

  async function play(e) {
    e.stopPropagation()
    if (progress !== null) return
    setFailed(false)
    if (url) return setPlaying(true)
    setProgress(0)
    try {
      setUrl(await openVideo(video, setProgress))
      setPlaying(true)
    } catch {
      setFailed(true)
    }
    setProgress(null)
  }

  if (playing && url) {
    return (
      <span className={`chat-video${upright ? ' upright' : ''}`} style={shape} onClick={(e) => e.stopPropagation()}>
        <video src={url} poster={poster || undefined} controls autoPlay playsInline aria-label={`Video from ${who}`} />
      </span>
    )
  }
  return (
    <span className={`chat-video${upright ? ' upright' : ''}`} style={shape}>
      <button type="button" className="chat-video-play" aria-label={`Play video from ${who}, ${clock(video.d)}`} onClick={play}>
        {poster ? <img src={poster} alt="" /> : <span className="chat-photo-wait" aria-hidden="true" />}
        <span className="chat-video-badge" aria-hidden="true">
          {progress === null ? <PlayIcon /> : `${Math.round(progress * 100)}%`}
        </span>
        <span className="chat-video-length" aria-hidden="true">
          {clock(video.d)}
        </span>
      </button>
      {progress !== null && (
        <span className="visually-hidden" role="status">
          Loading video
        </span>
      )}
      {failed && (
        <span className="chat-video-failed" role="alert">
          That video didn't load. Tap to try again.
        </span>
      )}
    </span>
  )
}
