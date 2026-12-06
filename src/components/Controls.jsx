// Small shared controls: choice chips, on/off switches and the pop up sheet.
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { CloseIcon } from './Icons.jsx'

export function Chip({ on, onClick, children }) {
  return (
    <button type="button" className="chip" aria-pressed={on} onClick={onClick}>
      {children}
    </button>
  )
}

export function ChipGroup({ label, options, value, onPick }) {
  return (
    <div className="filter-group">
      <span className="label">{label}</span>
      <SlideChoice label={label} options={options.map((o) => ({ value: o, label: o }))} value={value} onPick={onPick} />
    </div>
  )
}

// One choice out of a few, with a highlight that slides to the chosen option. Tap an option, or hold
// and drag along the row: the highlight follows the finger and the option it's on when you let go is
// picked. Only sideways drags are taken, so scrolling the page still works. Phones set to reduce
// motion get no slide. `look` is 'pills' (rounded chips) or 'segmented' (the Games and Courts switch).
// options: [{ value, label }], where label can be any content.
export function SlideChoice({ options, value, onPick, label, look = 'pills', className = '' }) {
  const box = useRef(null)
  const [preview, setPreview] = useState(null)
  const previewRef = useRef(null)
  const drag = useRef(null)
  const swallowClick = useRef(false)
  const [mark, setMark] = useState(null)
  const [animate, setAnimate] = useState(false)
  const chosen = options.findIndex((o) => o.value === value)
  const shown = preview ?? chosen
  const keys = options.map((o) => String(o.value)).join('|')

  // Where the highlight sits: over the shown option, measured from the page, and again whenever the
  // row changes size (a phone turned, fonts loaded, a row that wraps onto two lines).
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const measure = () => {
      const btn = el.querySelectorAll(':scope > button')[shown]
      setMark(btn ? { x: btn.offsetLeft, y: btn.offsetTop, w: btn.offsetWidth, h: btn.offsetHeight } : null)
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const watch = new ResizeObserver(measure)
    watch.observe(el)
    el.querySelectorAll(':scope > button').forEach((b) => watch.observe(b))
    return () => watch.disconnect()
  }, [shown, keys])

  // It's placed straight away the first time, and only slides after that.
  useEffect(() => {
    if (!mark || animate) return
    const id = requestAnimationFrame(() => requestAnimationFrame(() => setAnimate(true)))
    return () => cancelAnimationFrame(id)
  }, [mark, animate])

  const indexAt = useCallback((x, y) => {
    const buttons = [...box.current.querySelectorAll(':scope > button')]
    let best = null
    let bestDistance = Infinity
    buttons.forEach((b, i) => {
      const r = b.getBoundingClientRect()
      const dx = x < r.left ? r.left - x : x > r.right ? x - r.right : 0
      const dy = y < r.top ? r.top - y : y > r.bottom ? y - r.bottom : 0
      const d = dx * dx + dy * dy * 4
      if (d < bestDistance) {
        bestDistance = d
        best = i
      }
    })
    return best
  }, [])

  const show = (i) => {
    if (previewRef.current === i) return
    if (previewRef.current !== null) navigator.vibrate?.(6)
    previewRef.current = i
    setPreview(i)
  }

  const end = (pick) => {
    const d = drag.current
    drag.current = null
    if (!d?.on) return
    const i = previewRef.current
    previewRef.current = null
    setPreview(null)
    // The tap that ends a drag isn't a click on whatever is under the finger.
    swallowClick.current = true
    setTimeout(() => (swallowClick.current = false), 0)
    if (pick && i !== null && options[i] && options[i].value !== value) onPick(options[i].value)
  }

  const handlers = {
    onPointerDown: (e) => {
      if (e.button !== 0 || options.length < 2) return
      drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, on: false }
    },
    onPointerMove: (e) => {
      const d = drag.current
      if (!d || d.id !== e.pointerId) return
      if (!d.on) {
        const dx = Math.abs(e.clientX - d.x)
        const dy = Math.abs(e.clientY - d.y)
        if (dy > 10 && dy > dx) {
          drag.current = null
          return
        }
        if (dx < 8) return
        d.on = true
        box.current.setPointerCapture?.(e.pointerId)
        previewRef.current = chosen >= 0 ? chosen : null
      }
      show(indexAt(e.clientX, e.clientY))
    },
    onPointerUp: () => end(true),
    onPointerCancel: () => end(false),
    onLostPointerCapture: () => drag.current?.on && end(true),
    onClickCapture: (e) => {
      if (!swallowClick.current) return
      e.preventDefault()
      e.stopPropagation()
    },
  }

  const markStyle = mark
    ? { width: mark.w, height: mark.h, transform: `translate(${mark.x}px, ${mark.y}px)` }
    : { display: 'none' }

  return (
    <div
      ref={box}
      className={`slide-choice ${look === 'segmented' ? 'segmented' : 'chip-row pills'}${animate ? ' sliding' : ''}${preview !== null ? ' dragging' : ''} ${className}`}
      role={label ? 'group' : undefined}
      aria-label={label}
      {...handlers}
    >
      <span className="slide-mark" aria-hidden="true" style={markStyle} />
      {options.map((o, i) => (
        <button
          key={String(o.value)}
          type="button"
          className={look === 'segmented' ? undefined : 'chip'}
          aria-pressed={o.value === value}
          data-on={i === shown}
          onClick={() => onPick(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Switch({ on, onChange, label, description }) {
  return (
    <button type="button" className="switch" aria-pressed={on} onClick={() => onChange(!on)}>
      <span style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 2 }}>
        <span>{label}</span>
        {description && <span className="muted" style={{ fontSize: 13, fontWeight: 400 }}>{description}</span>}
      </span>
      <span className="switch-track">
        <span className="switch-knob" />
      </span>
    </button>
  )
}

export function Sheet({ title, onClose, children }) {
  const titleId = useId()
  const panel = useRef(null)
  const closeRef = useRef(onClose)

  useEffect(() => {
    closeRef.current = onClose
  })

  // Runs once when the sheet opens: focus it, stop the page behind from scrolling,
  // and close on Escape. On close, focus goes back to the button that opened it.
  useEffect(() => {
    const opener = document.activeElement
    const onKey = (e) => {
      if (e.key === 'Escape') closeRef.current()
    }
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    document.addEventListener('keydown', onKey)
    panel.current?.focus()
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = previousOverflow
      if (opener && typeof opener.focus === 'function') opener.focus()
    }
  }, [])

  return (
    <div className="sheet-scrim" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sheet" role="dialog" aria-modal="true" aria-labelledby={titleId} ref={panel} tabIndex={-1}>
        <div className="sheet-head">
          <h2 id={titleId}>{title}</h2>
          <button type="button" className="icon-btn" aria-label="Close" onClick={onClose}>
            <CloseIcon />
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}
