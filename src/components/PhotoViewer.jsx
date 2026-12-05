import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { BackIcon, CloseIcon } from './Icons.jsx'

// Shows a chat's photos full screen. Arrow keys or the buttons move between photos in the same
// message; Escape, the close button or a tap outside the photo closes it.
export default function PhotoViewer({ urls, index, title, onIndex, onClose }) {
  const closeBtn = useRef(null)
  const closeRef = useRef(onClose)
  const many = urls.length > 1
  useEffect(() => {
    closeRef.current = onClose
  })

  useEffect(() => {
    const opener = document.activeElement
    const before = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    closeBtn.current?.focus()
    return () => {
      document.body.style.overflow = before
      if (opener && typeof opener.focus === 'function') opener.focus()
    }
  }, [])

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        closeRef.current()
      } else if (many && e.key === 'ArrowRight') onIndex((index + 1) % urls.length)
      else if (many && e.key === 'ArrowLeft') onIndex((index - 1 + urls.length) % urls.length)
    }
    document.addEventListener('keydown', onKey, true)
    return () => document.removeEventListener('keydown', onKey, true)
  }, [index, many, onIndex, urls.length])

  const url = urls[index]
  return createPortal(
    <div className="photo-viewer" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="photo-viewer-bar">
        <span>{many ? `Photo ${index + 1} of ${urls.length}` : title}</span>
        <button ref={closeBtn} type="button" className="icon-btn" aria-label="Close photo" onClick={onClose}>
          <CloseIcon />
        </button>
      </div>
      <div className="photo-viewer-stage" onClick={(e) => e.target === e.currentTarget && onClose()}>
        {url ? <img src={url} alt={title} /> : <p className="photo-viewer-wait">Loading the photo…</p>}
      </div>
      {many && (
        <div className="photo-viewer-nav">
          <button type="button" className="icon-btn" aria-label="Previous photo" onClick={() => onIndex((index - 1 + urls.length) % urls.length)}>
            <BackIcon />
          </button>
          <button type="button" className="icon-btn" aria-label="Next photo" onClick={() => onIndex((index + 1) % urls.length)}>
            <BackIcon style={{ transform: 'scaleX(-1)' }} />
          </button>
        </div>
      )}
    </div>,
    document.body,
  )
}
