import { useRef } from 'react'

const HOLD_MS = 450
const MOVE_PX = 10

// Press and hold on a touch screen, or right click with a mouse, calls onLongPress.
// A tap that follows a long press is ignored, so it doesn't also count as a tap.
export function useLongPress(onLongPress) {
  const timer = useRef(null)
  const start = useRef(null)
  const fired = useRef(false)

  const cancel = () => {
    clearTimeout(timer.current)
    timer.current = null
  }

  return {
    onPointerDown(e) {
      fired.current = false
      if (e.pointerType === 'mouse') return
      start.current = { x: e.clientX, y: e.clientY }
      cancel()
      const target = e.currentTarget
      timer.current = setTimeout(() => {
        fired.current = true
        if (navigator.vibrate) navigator.vibrate(10)
        onLongPress(target)
      }, HOLD_MS)
    },
    onPointerMove(e) {
      if (!timer.current || !start.current) return
      if (Math.abs(e.clientX - start.current.x) > MOVE_PX || Math.abs(e.clientY - start.current.y) > MOVE_PX) cancel()
    },
    onPointerUp: cancel,
    onPointerCancel: cancel,
    onPointerLeave: cancel,
    onContextMenu(e) {
      e.preventDefault()
      cancel()
      if (!fired.current) {
        fired.current = true
        onLongPress(e.currentTarget)
      }
    },
    // Call at the start of a click handler: true means this click ends a long press.
    wasLongPress() {
      const was = fired.current
      fired.current = false
      return was
    },
  }
}
