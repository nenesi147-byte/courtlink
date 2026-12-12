// A sheet, menu or screen that handled the Esc key itself says so here, so the same press doesn't
// also go back a page (see lib/shortcuts.jsx).
const used = new WeakSet()

export function escapeUsed(event) {
  used.add(event.nativeEvent || event)
}

export function wasEscapeUsed(event) {
  return used.has(event)
}
