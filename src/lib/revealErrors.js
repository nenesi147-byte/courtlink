// Takes a person to an error they can't see.
//
// On a phone a form is often longer than the screen. Someone taps the button at the bottom, the message about
// what went wrong appears above the top edge, and nothing seems to happen. This watches the page for error
// messages. When one appears because of something the person just did, and it's off the screen, the page
// scrolls to it and puts the cursor in the field it's about.
//
// It leaves alone anything that appears on its own, such as a list that failed to load when a page opened:
// pulling the page there unasked would be worse than the error.

const ERRORS = '.field-error, .form-error, [role="alert"]'
const RECENT_MS = 20000 // a slow connection can take a while to answer
const TOP_BAR = 76 // the header on computers, and some air on phones
const BOTTOM_BAR = 96 // the tab bar on phones

let last = null // { at, path, target } for the latest tap, key press or form send
let waiting = new Set()
let timer = 0

function noteAction(e) {
  last = { at: Date.now(), path: location.pathname, target: e.target instanceof Element ? e.target : null, sent: e.type === 'submit' }
}

// Someone filling in one field shouldn't be pulled away because another field's check came back late
// (a username that turned out to be taken, say). Pressing the form's button is different: then they asked.
function typingElsewhere(el) {
  const active = document.activeElement
  if (last?.sent || !active || !active.matches('input, textarea, select')) return false
  return !el.closest('.field')?.contains(active)
}

// Did the person do something on this page a moment ago, with what they touched still on it?
function fromAnAction() {
  if (!last || Date.now() - last.at > RECENT_MS) return false
  if (last.path !== location.pathname) return false
  return !last.target || last.target.isConnected
}

function hidden(el) {
  const r = el.getBoundingClientRect()
  if (!r.width && !r.height) return false // not drawn at all, so there's nowhere to go
  const height = window.visualViewport?.height ?? window.innerHeight
  return r.top < TOP_BAR || r.bottom > height - BOTTOM_BAR
}

function reveal(el) {
  const field = el.closest('.field')
  const input = field?.querySelector('input, select, textarea')
  const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  if (hidden(el)) (field || el).scrollIntoView({ block: 'center', behavior: calm ? 'auto' : 'smooth' })
  // The cursor goes to the field so it can be fixed straight away. preventScroll stops the browser jumping
  // there on its own, which would fight the smooth scroll above.
  if (input && document.activeElement !== input) input.focus({ preventScroll: true })
}

function flush() {
  timer = 0
  const found = [...waiting].filter((el) => el.isConnected && el.textContent.trim())
  waiting = new Set()
  if (!found.length || !fromAnAction()) return
  if (found.every(typingElsewhere)) return
  // Several fields can fail at once. Go to the one nearest the top.
  found.sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1))
  reveal(found[0])
}

function queue(el) {
  waiting.add(el)
  if (!timer) timer = window.setTimeout(flush, 60)
}

function onMutations(list) {
  for (const m of list) {
    if (m.type === 'characterData') {
      const el = m.target.parentElement?.closest(ERRORS)
      if (el) queue(el)
      continue
    }
    const inside = m.target instanceof Element ? m.target.closest(ERRORS) : null
    if (inside && m.addedNodes.length) queue(inside)
    for (const node of m.addedNodes) {
      if (!(node instanceof Element)) continue
      if (node.matches(ERRORS)) queue(node)
      else node.querySelectorAll?.(ERRORS).forEach(queue)
    }
  }
}

// Sending a form again with the same mistakes changes nothing on the page, so nothing above would fire.
// After every send, look inside that form for an error that's still off the screen.
function onSubmit(e) {
  noteAction(e)
  const form = e.target
  if (!(form instanceof HTMLFormElement)) return
  window.setTimeout(() => {
    if (!form.isConnected) return
    const first = [...form.querySelectorAll(ERRORS)].find((el) => el.textContent.trim())
    if (first && hidden(first)) reveal(first)
  }, 120)
}

export function startErrorReveal() {
  if (typeof window === 'undefined' || typeof MutationObserver === 'undefined') return
  document.addEventListener('pointerdown', noteAction, true)
  document.addEventListener('keydown', noteAction, true)
  document.addEventListener('submit', onSubmit, true)
  new MutationObserver(onMutations).observe(document.body, { childList: true, subtree: true, characterData: true })
}
