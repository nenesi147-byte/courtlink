import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Sheet } from './Controls.jsx'

// Phones and narrow windows get a sheet from the bottom; a computer with a mouse gets a small
// menu next to the message.
export function wantsSheet() {
  if (typeof window === 'undefined') return true
  return window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 900
}

// Runs an action after the menu has closed, so the action can move focus (for example into
// the message box) without the menu putting focus back where it was.
function pick(item, onClose) {
  onClose()
  setTimeout(item.onSelect, 0)
}

function Items({ items, onClose }) {
  return items.map((item) => (
    <button
      key={item.label}
      type="button"
      role="menuitem"
      className={`account-menu-item${item.danger ? ' menu-danger' : ''}`}
      onClick={() => pick(item, onClose)}
    >
      {item.icon}
      {item.label}
    </button>
  ))
}

// The actions for one message. items: [{ label, icon, onSelect, danger }].
export default function MessageMenu({ anchor, title, detail, items, onClose, alignRight }) {
  const [asSheet] = useState(wantsSheet)
  if (asSheet) {
    return (
      <Sheet title={title} onClose={onClose}>
        {detail && <p className="msg-menu-detail">{detail}</p>}
        <div className="msg-menu-list" role="menu" aria-label={title}>
          <Items items={items} onClose={onClose} />
        </div>
      </Sheet>
    )
  }
  return <Popover anchor={anchor} title={title} detail={detail} items={items} onClose={onClose} alignRight={alignRight} />
}

function Popover({ anchor, title, detail, items, onClose, alignRight }) {
  const panel = useRef(null)
  const [pos, setPos] = useState(null)
  const closeRef = useRef(onClose)
  useEffect(() => {
    closeRef.current = onClose
  })

  // Below the message if it fits, otherwise above, and always inside the window. It follows
  // the message when the chat or the page scrolls, and closes once the message is out of view.
  useLayoutEffect(() => {
    if (!anchor) return
    let frame = 0
    const place = () => {
      frame = 0
      if (!panel.current || !anchor.isConnected) return closeRef.current()
      const a = anchor.getBoundingClientRect()
      const box = anchor.closest('.messages')?.getBoundingClientRect()
      const top = box ? Math.max(box.top, 0) : 0
      const bottom = box ? Math.min(box.bottom, window.innerHeight) : window.innerHeight
      if (a.bottom < top || a.top > bottom) return closeRef.current()
      const p = panel.current.getBoundingClientRect()
      const fitsBelow = a.bottom + 6 + p.height <= window.innerHeight - 8
      const y = fitsBelow ? a.bottom + 6 : Math.max(8, a.top - 6 - p.height)
      const wanted = alignRight ? a.right - p.width : a.left
      const x = Math.min(Math.max(8, wanted), window.innerWidth - p.width - 8)
      setPos({ top: y, left: x })
    }
    const later = () => {
      if (!frame) frame = requestAnimationFrame(place)
    }
    place()
    window.addEventListener('scroll', later, true)
    window.addEventListener('resize', later)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', later, true)
      window.removeEventListener('resize', later)
    }
  }, [anchor, alignRight])

  // Focus the first action. Close on Escape (focus goes back to the message's button) or on a
  // click elsewhere.
  useEffect(() => {
    panel.current?.querySelector('[role="menuitem"]')?.focus({ preventScroll: true })
    const close = () => closeRef.current()
    const onDown = (e) => {
      if (!panel.current?.contains(e.target) && !anchor?.contains(e.target)) close()
    }
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        close()
        anchor?.focus?.()
      }
    }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey, true)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey, true)
    }
  }, [anchor])

  // Up and down arrows move between actions.
  function onKeyDown(e) {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
    e.preventDefault()
    const all = [...panel.current.querySelectorAll('[role="menuitem"]')]
    const i = all.indexOf(document.activeElement)
    const next = e.key === 'ArrowDown' ? (i + 1) % all.length : (i - 1 + all.length) % all.length
    all[next]?.focus()
  }

  return createPortal(
    <div
      ref={panel}
      className="msg-menu card"
      role="menu"
      aria-label={title}
      onKeyDown={onKeyDown}
      style={{ top: pos ? pos.top : -9999, left: pos ? pos.left : -9999 }}
    >
      {detail && <p className="msg-menu-detail">{detail}</p>}
      <Items items={items} onClose={onClose} />
    </div>,
    document.body,
  )
}
