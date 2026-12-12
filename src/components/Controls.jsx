// Small shared controls: choice chips, on/off switches and the pop up sheet.
import { useEffect, useId, useRef } from 'react'
import { useSlide } from '../lib/useSlide.js'
import { CloseIcon } from './Icons.jsx'
import { escapeUsed } from '../lib/escape.js'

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

// One choice out of a few, with a highlight that slides to the chosen option. Tap an option, or press
// and slide: the highlight stays under the finger and the option it's nearest when you let go is picked
// (see useSlide). `look` is 'pills' (rounded chips) or 'segmented' (the Games and Courts switch).
// options: [{ value, label }], where label can be any content.
export function SlideChoice({ options, value, onPick, label, look = 'pills', className = '' }) {
  const chosen = options.findIndex((o) => o.value === value)
  const slide = useSlide({
    count: options.length,
    chosen,
    onPick: (i) => onPick(options[i].value),
    watch: options.map((o) => String(o.value)).join('|'),
  })

  return (
    <div
      ref={slide.ref}
      className={`slide-choice ${look === 'segmented' ? 'segmented' : 'chip-row pills'}${slide.state} ${className}`}
      role={label ? 'group' : undefined}
      aria-label={label}
      {...slide.handlers}
    >
      <span className="slide-mark" aria-hidden="true" style={slide.markStyle} />
      {options.map((o, i) => (
        <button
          key={String(o.value)}
          type="button"
          className={look === 'segmented' ? undefined : 'chip'}
          aria-pressed={o.value === value}
          data-slide-item=""
          data-on={i === slide.shown}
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
      if (e.key !== 'Escape') return
      escapeUsed(e)
      closeRef.current()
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
