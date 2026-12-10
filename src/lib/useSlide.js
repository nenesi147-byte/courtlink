// A highlight you can slide with your finger, shared by the choice pills, the two way switches and the
// bottom bar. At rest it sits on the chosen item. Press and move sideways and it comes away and stays
// under the finger, free to go anywhere inside the row (or rows, when pills wrap). Let go and it settles
// on the nearest item, which is picked. A drag that starts up or down is left to the page so it scrolls.
//
// The row is the element given `ref`, the things to choose between are its direct children marked
// data-slide-item, and the highlight is a child with class slide-mark that takes `markStyle`.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'

const ITEMS = ':scope > [data-slide-item]'
const START = 6 // sideways pixels before a press becomes a drag
const TAP_MS = 600 // a press longer than this is a hold, not a tap
const TAP_WAIT = 70 // how long the browser gets to report a tap as a click before it's done for it
const TAP_ECHO = 500 // a late click from the browser for a tap already handled is dropped for this long
const clamp = (n, low, high) => Math.min(Math.max(n, low), Math.max(low, high))

export function useSlide({ count, chosen, onPick, watch = '' }) {
  const box = useRef(null)
  const drag = useRef(null)
  const swallowClick = useRef(false)
  const tap = useRef(null) // a finger press that hasn't moved: { id, x, y, at, item }
  const owed = useRef(null) // an item whose tap the browser hasn't turned into a click yet
  const echo = useRef(null) // { item, until }: a tap this code clicked for, in case the browser's click still comes
  const [rest, setRest] = useState(null) // where the shown item is: { x, y, w, h }
  const [held, setHeld] = useState(null) // while a finger has it: { cx, cy, w, h, i }
  const [pending, setPending] = useState(null) // just let go on this one, and the pick hasn't landed yet
  const [animate, setAnimate] = useState(false)
  const shown = held ? held.i : (pending ?? chosen)

  // Where the highlight rests, measured again whenever the row changes size (a phone turned, fonts
  // loaded, pills wrapping onto a second line).
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const measure = () => {
      const item = el.querySelectorAll(ITEMS)[shown]
      setRest(item ? { x: item.offsetLeft, y: item.offsetTop, w: item.offsetWidth, h: item.offsetHeight } : null)
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    el.querySelectorAll(ITEMS).forEach((item) => observer.observe(item))
    return () => observer.disconnect()
  }, [shown, count, watch])

  // It's placed straight away the first time, and only slides after that.
  useEffect(() => {
    if (!rest || animate) return
    const id = requestAnimationFrame(() => requestAnimationFrame(() => setAnimate(true)))
    return () => cancelAnimationFrame(id)
  }, [rest, animate])

  // After letting go, the highlight waits on the new item until the pick lands. If the pick is turned
  // down (a page that sends you to log in, say) it goes back.
  useEffect(() => {
    if (pending === null) return
    if (pending === chosen) return setPending(null)
    const id = setTimeout(() => setPending(null), 700)
    return () => clearTimeout(id)
  }, [pending, chosen])

  // A point on the screen, as a position inside the row.
  const local = (x, y) => {
    const el = box.current
    const r = el.getBoundingClientRect()
    return { x: x - r.left - el.clientLeft + el.scrollLeft, y: y - r.top - el.clientTop + el.scrollTop }
  }

  const begin = (d) => {
    const el = box.current
    el.setPointerCapture?.(d.id)
    d.on = true
    d.items = [...el.querySelectorAll(ITEMS)].map((b) => ({ x: b.offsetLeft, y: b.offsetTop, w: b.offsetWidth, h: b.offsetHeight }))
    d.x0 = Math.min(...d.items.map((it) => it.x))
    d.x1 = Math.max(...d.items.map((it) => it.x + it.w))
    d.y0 = Math.min(...d.items.map((it) => it.y))
    d.y1 = Math.max(...d.items.map((it) => it.y + it.h))
    // Grabbed by the highlight itself, it keeps the same spot under the finger. Starting anywhere else,
    // it comes to the finger.
    const start = local(d.x, d.y)
    const c = d.items[chosen]
    const onIt = c && start.x >= c.x && start.x <= c.x + c.w && start.y >= c.y && start.y <= c.y + c.h
    d.gx = onIt ? start.x - (c.x + c.w / 2) : 0
    d.gy = onIt ? start.y - (c.y + c.h / 2) : 0
    d.i = chosen >= 0 ? chosen : null
  }

  const nearest = (items, x, y) => {
    let best = 0
    let bestDistance = Infinity
    items.forEach((it, i) => {
      const dx = x < it.x ? it.x - x : x > it.x + it.w ? x - it.x - it.w : 0
      const dy = y < it.y ? it.y - y : y > it.y + it.h ? y - it.y - it.h : 0
      const distance = dx * dx + dy * dy
      if (distance < bestDistance) {
        bestDistance = distance
        best = i
      }
    })
    return best
  }

  const end = (pick) => {
    const d = drag.current
    drag.current = null
    if (!d?.on) return
    setHeld(null)
    // Lifting the finger at the end of a drag isn't a tap on whatever is under it.
    swallowClick.current = true
    setTimeout(() => (swallowClick.current = false), 0)
    if (pick && d.i !== null && d.i !== chosen) {
      setPending(d.i)
      onPick(d.i)
    }
  }

  const handlers = {
    onPointerDown: (e) => {
      if (e.button !== 0 || count < 2) return
      drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, on: false }
      const item = e.pointerType === 'touch' ? e.target.closest?.('[data-slide-item]') : null
      tap.current = item ? { id: e.pointerId, x: e.clientX, y: e.clientY, at: performance.now(), item } : null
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
        if (dx < START) return
        begin(d)
      }
      const p = local(e.clientX, e.clientY)
      const i = nearest(d.items, p.x - d.gx, p.y - d.gy)
      const it = d.items[i]
      if (i !== d.i) {
        if (d.i !== null) navigator.vibrate?.(6)
        d.i = i
      }
      setHeld({
        cx: clamp(p.x - d.gx, d.x0 + it.w / 2, d.x1 - it.w / 2),
        cy: clamp(p.y - d.gy, d.y0 + it.h / 2, d.y1 - it.h / 2),
        w: it.w,
        h: it.h,
        i,
      })
    },
    onPointerUp: (e) => {
      const wasDrag = Boolean(drag.current?.on)
      end(true)
      // For about a third of a second after a slide, phones report the next tap's press and lift but never
      // the click that should follow, so the tap does nothing. When a clean tap's click doesn't arrive,
      // click the item here instead.
      const t = tap.current
      tap.current = null
      if (wasDrag || !t || t.id !== e.pointerId) return
      if (performance.now() - t.at > TAP_MS || Math.hypot(e.clientX - t.x, e.clientY - t.y) > 10) return
      owed.current = t.item
      setTimeout(() => {
        if (owed.current !== t.item) return
        owed.current = null
        if (!t.item.isConnected) return
        echo.current = { item: t.item, until: performance.now() + TAP_ECHO }
        t.item.click()
      }, TAP_WAIT)
    },
    onPointerCancel: () => {
      tap.current = null
      end(false)
    },
    // A finger starts out tied to the item it touched. Taking it over for the row releases that tie,
    // which reports here too, so only the row itself losing the finger ends the drag.
    onLostPointerCapture: (e) => e.target === box.current && drag.current?.on && end(true),
    onClickCapture: (e) => {
      const item = e.target.closest?.('[data-slide-item]')
      if (e.isTrusted && item) {
        // The browser did report the tap. If this code already clicked for it, this one is the echo.
        if (owed.current === item) owed.current = null
        else if (echo.current?.item === item && performance.now() < echo.current.until) {
          echo.current = null
          e.preventDefault()
          e.stopPropagation()
          return
        }
      }
      if (!swallowClick.current) return
      e.preventDefault()
      e.stopPropagation()
    },
    // Links and pictures have their own drag in desktop browsers, which would take over from this one.
    onDragStart: (e) => e.preventDefault(),
  }

  // Placed by its middle, so it stays under the finger while its width changes from one item's to the next.
  const at = held || (rest && { cx: rest.x + rest.w / 2, cy: rest.y + rest.h / 2, w: rest.w, h: rest.h })
  const markStyle = at
    ? { width: at.w, height: at.h, transform: `translate(${at.cx}px, ${at.cy}px) translate(-50%, -50%)` }
    : { display: 'none' }

  return { ref: box, handlers, markStyle, shown, state: `${animate ? ' sliding' : ''}${held ? ' dragging' : ''}` }
}
