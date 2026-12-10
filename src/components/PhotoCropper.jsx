import { useCallback, useEffect, useRef, useState } from 'react'
import { Sheet } from './Controls.jsx'
import { AVATAR_SIDE } from '../lib/avatars.js'

const MAX_ZOOM = 3
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))

// Lets someone choose the square part of a picture that becomes their profile photo: drag to move,
// the slider (or pinch, or the mouse wheel) to zoom, arrow keys to nudge. `onDone` gets a small JPG.
// The JPG is drawn fresh, so nothing hidden in the original file (place, phone model) comes along.
export default function PhotoCropper({ file, busy, error, onDone, onCancel }) {
  const stage = useRef(null)
  const img = useRef(null)
  const [src, setSrc] = useState(null)
  const [natural, setNatural] = useState(null) // { w, h }
  const [side, setSide] = useState(0) // the square's size on screen
  const [zoom, setZoom] = useState(1)
  const [at, setAt] = useState({ x: 0, y: 0 }) // the picture's top left corner inside the square
  const [failed, setFailed] = useState(false)
  const drag = useRef(null)
  const touches = useRef(new Map())
  const pinch = useRef(null)

  useEffect(() => {
    const url = URL.createObjectURL(file)
    setSrc(url)
    setNatural(null)
    setFailed(false)
    setZoom(1)
    return () => URL.revokeObjectURL(url)
  }, [file])

  // The square follows the sheet's width.
  useEffect(() => {
    const el = stage.current
    if (!el) return
    const measure = () => setSide(el.clientWidth)
    measure()
    const watcher = new ResizeObserver(measure)
    watcher.observe(el)
    return () => watcher.disconnect()
  }, [])

  const base = natural && side ? side / Math.min(natural.w, natural.h) : 0
  const shown = natural ? { w: natural.w * base * zoom, h: natural.h * base * zoom } : { w: 0, h: 0 }
  const keepIn = useCallback(
    (p, size = shown) => ({ x: clamp(p.x, side - size.w, 0), y: clamp(p.y, side - size.h, 0) }),
    [side, shown.w, shown.h], // eslint-disable-line react-hooks/exhaustive-deps
  )

  // Starts centred, and stays inside the square when the square changes size.
  const centred = useRef(false)
  useEffect(() => {
    if (!natural || !side) return
    if (!centred.current) {
      centred.current = true
      setAt({ x: (side - natural.w * base) / 2, y: (side - natural.h * base) / 2 })
    } else {
      setAt((p) => keepIn(p))
    }
  }, [natural, side]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    centred.current = false
  }, [file])

  // Zooming keeps the middle of the square (or the given point) where it is.
  function zoomTo(next, around = { x: side / 2, y: side / 2 }) {
    if (!natural || !side) return
    const z = clamp(next, 1, MAX_ZOOM)
    const scale = base * zoom
    const px = (around.x - at.x) / scale
    const py = (around.y - at.y) / scale
    const size = { w: natural.w * base * z, h: natural.h * base * z }
    setZoom(z)
    setAt(keepIn({ x: around.x - px * base * z, y: around.y - py * base * z }, size))
  }

  const pointIn = (e) => {
    const box = stage.current.getBoundingClientRect()
    return { x: e.clientX - box.left, y: e.clientY - box.top }
  }

  function down(e) {
    if (!natural || busy) return
    stage.current.setPointerCapture?.(e.pointerId)
    touches.current.set(e.pointerId, pointIn(e))
    if (touches.current.size === 2) {
      const [a, b] = [...touches.current.values()]
      pinch.current = { gap: Math.hypot(a.x - b.x, a.y - b.y) || 1, zoom }
      drag.current = null
    } else {
      drag.current = { from: pointIn(e), at }
    }
  }
  function move(e) {
    if (!touches.current.has(e.pointerId)) return
    touches.current.set(e.pointerId, pointIn(e))
    if (pinch.current && touches.current.size === 2) {
      const [a, b] = [...touches.current.values()]
      const gap = Math.hypot(a.x - b.x, a.y - b.y) || 1
      zoomTo((pinch.current.zoom * gap) / pinch.current.gap, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
    } else if (drag.current) {
      const now = pointIn(e)
      setAt(keepIn({ x: drag.current.at.x + now.x - drag.current.from.x, y: drag.current.at.y + now.y - drag.current.from.y }))
    }
  }
  function up(e) {
    touches.current.delete(e.pointerId)
    pinch.current = null
    drag.current = null
  }
  function key(e) {
    const step = e.shiftKey ? 40 : 10
    const moves = { ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] }
    if (moves[e.key]) {
      e.preventDefault()
      setAt((p) => keepIn({ x: p.x + moves[e.key][0], y: p.y + moves[e.key][1] }))
    } else if (e.key === '+' || e.key === '=') {
      e.preventDefault()
      zoomTo(zoom + 0.1)
    } else if (e.key === '-') {
      e.preventDefault()
      zoomTo(zoom - 0.1)
    }
  }

  // The wheel has to be able to stop the page scrolling, which React's own wheel listener can't.
  const wheel = useRef(null)
  wheel.current = (e) => {
    e.preventDefault()
    zoomTo(zoom * (e.deltaY < 0 ? 1.08 : 1 / 1.08), pointIn(e))
  }
  useEffect(() => {
    const el = stage.current
    if (!el) return
    const onWheel = (e) => wheel.current(e)
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [])

  function use() {
    if (!natural || !side || busy) return
    const scale = base * zoom
    const canvas = document.createElement('canvas')
    canvas.width = AVATAR_SIDE
    canvas.height = AVATAR_SIDE
    const ctx = canvas.getContext('2d')
    // White behind pictures with see through parts, which JPG can't keep.
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, AVATAR_SIDE, AVATAR_SIDE)
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(img.current, -at.x / scale, -at.y / scale, side / scale, side / scale, 0, 0, AVATAR_SIDE, AVATAR_SIDE)
    canvas.toBlob((blob) => (blob ? onDone(blob) : setFailed(true)), 'image/jpeg', 0.85)
  }

  return (
    <Sheet title="Position your photo" onClose={busy ? () => {} : onCancel}>
      <div className="cropper">
        <div
          ref={stage}
          className="cropper-stage"
          tabIndex={0}
          role="group"
          aria-label="Your photo. Drag to move it, or use the arrow keys. Plus and minus zoom."
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
          onKeyDown={key}
        >
          {src && !failed && (
            <img
              ref={img}
              src={src}
              alt=""
              draggable={false}
              onLoad={(e) => setNatural({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })}
              onError={() => setFailed(true)}
              style={{ width: shown.w || undefined, height: shown.h || undefined, transform: `translate(${at.x}px, ${at.y}px)`, visibility: natural ? 'visible' : 'hidden' }}
            />
          )}
          <span className="cropper-ring" aria-hidden="true" />
        </div>
        {failed ? (
          <p className="form-error" role="alert">
            That photo couldn't be opened. Try a JPG or PNG.
          </p>
        ) : (
          <label className="cropper-zoom">
            <span className="label">Zoom</span>
            <input type="range" min={1} max={MAX_ZOOM} step={0.01} value={zoom} disabled={!natural || busy} onChange={(e) => zoomTo(Number(e.target.value))} />
          </label>
        )}
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="cropper-actions">
          <button type="button" className="btn btn-primary" disabled={!natural || failed || busy} onClick={use}>
            {busy ? 'Saving…' : 'Use this photo'}
          </button>
          <button type="button" className="btn btn-secondary" disabled={busy} onClick={onCancel}>
            Cancel
          </button>
        </div>
      </div>
    </Sheet>
  )
}
