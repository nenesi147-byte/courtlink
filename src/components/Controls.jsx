// Small shared controls: choice chips, on/off switches and the pop up sheet.
import { useEffect, useId, useRef } from 'react'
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
      <div className="chip-row">
        {options.map((option) => (
          <Chip key={option} on={value === option} onClick={() => onPick(option)}>
            {option}
          </Chip>
        ))}
      </div>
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
