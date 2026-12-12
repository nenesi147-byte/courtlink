import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from './auth.jsx'
import { useSearch } from './search.jsx'
import { useMediaQuery } from './useMediaQuery.js'
import { wasEscapeUsed } from './escape.js'
import { Sheet } from '../components/Controls.jsx'

// Keyboard shortcuts for computers. Single keys, the same on Windows and Mac, because Ctrl and ⌘
// combinations belong to the browser (Ctrl+G is "find next").
//
// - They never run while someone is typing, choosing from a list, or has a sheet or menu open.
// - They can be turned off in Settings. Single keys can fire by accident for people who use voice
//   control, so the switch is saved on the account and follows them to every computer.
// - Esc first closes whatever is open (each sheet and menu does that itself). With nothing open it
//   presses the page's own Back button, so it goes exactly where Back would. It never leaves a form, or
//   a page where something has been typed.

// A device with a mouse or trackpad, which is where a keyboard is expected.
export const HAS_KEYBOARD = '(hover: hover) and (pointer: fine)'

export const SHORTCUTS = [
  { keys: ['Esc'], does: "Close what's open, or go back a page" },
  { keys: ['G'], does: 'Create a game' },
  { keys: ['E'], does: 'Explore' },
  { keys: ['M'], does: 'Map' },
  { keys: ['I'], does: 'Inbox' },
  { keys: ['P'], does: 'Your profile' },
  { keys: ['/'], does: 'Find a court by name' },
  { keys: ['?'], does: 'Show this list' },
]

const PAGES = { g: '/create', e: '/', m: '/map', i: '/inbox', p: '/profile' }

const OPEN = '[aria-modal="true"], [role="menu"], [role="listbox"]'
const TEXT_INPUTS = ['text', 'search', 'email', 'url', 'tel', 'password', 'number', 'date', 'time', 'datetime-local', 'month', 'week']

function isTextBox(el) {
  if (!el || !el.tagName) return false
  if (el.isContentEditable) return true
  if (el.tagName === 'TEXTAREA') return true
  return el.tagName === 'INPUT' && TEXT_INPUTS.includes(el.type)
}

// Somewhere a letter key already means something: a text box, a list of choices, a slider.
function takesKeys(el) {
  if (!el || !el.closest) return false
  if (isTextBox(el) || el.tagName === 'SELECT') return true
  if (el.tagName === 'INPUT' && el.type === 'range') return true
  return Boolean(el.closest('[role="textbox"], [role="combobox"], [role="menu"], [role="listbox"], [role="radiogroup"], [role="slider"]'))
}

// Something typed on this page that going back would throw away.
function hasTypedText() {
  return [...document.querySelectorAll('main textarea, main input')].some((el) => isTextBox(el) && el.type !== 'search' && el.value.trim() !== '')
}

function focusWhenThere(id, tries = 40) {
  const el = document.getElementById(id)
  if (el) {
    el.focus()
    el.select?.()
  } else if (tries > 0) {
    requestAnimationFrame(() => focusWhenThere(id, tries - 1))
  }
}

const ShortcutsContext = createContext({ available: false, on: false, saved: false, setOn: async () => {}, showList: () => {} })

export function ShortcutsProvider({ children }) {
  const auth = useAuth()
  const search = useSearch()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const available = useMediaQuery(HAS_KEYBOARD)
  // Logged in: the account's own setting. Not logged in: a choice that lasts for this visit.
  const onAccount = auth.user && auth.privateProfile ? auth.privateProfile.keyboard_shortcuts !== false : null
  const [forNow, setForNow] = useState(true)
  const on = onAccount ?? forNow
  const [listOpen, setListOpen] = useState(false)

  const setOn = useCallback(
    async (next) => {
      if (onAccount === null) {
        setForNow(next)
        return
      }
      await auth.savePrivate({ keyboard_shortcuts: next })
      await auth.reloadProfile()
    },
    [auth, onAccount]
  )

  // The listener reads the latest values without being added again on every page.
  const live = useRef({})
  useEffect(() => {
    live.current = { pathname, navigate, setTab: search.setTab }
  })

  useEffect(() => {
    if (!available || !on) return
    // Noted before anything reacts to the key: was a sheet or menu open when it was pressed?
    let openAtPress = false
    const note = () => {
      openAtPress = Boolean(document.querySelector(OPEN))
    }
    const onKey = (e) => {
      if (e.defaultPrevented || e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return
      const target = e.target instanceof Element ? e.target : null
      const { pathname: here, navigate: go, setTab } = live.current

      if (e.key === 'Escape') {
        if (wasEscapeUsed(e) || openAtPress || e.repeat) return
        if (target?.tagName === 'SELECT') return
        if (isTextBox(target)) {
          target.blur()
          return
        }
        const back = document.querySelector('main [data-back]')
        if (!back || hasTypedText()) return
        e.preventDefault()
        back.click()
        return
      }

      if (e.repeat || openAtPress || takesKeys(target)) return
      const key = e.key.length === 1 ? e.key.toLowerCase() : e.key
      if (PAGES[key]) {
        e.preventDefault()
        if (here !== PAGES[key]) go(PAGES[key])
      } else if (key === '/') {
        e.preventDefault()
        setTab('courts')
        if (here !== '/') go('/')
        focusWhenThere('court-name-search')
      } else if (key === '?') {
        e.preventDefault()
        setListOpen(true)
      }
    }
    window.addEventListener('keydown', note, true)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', note, true)
      window.removeEventListener('keydown', onKey)
    }
  }, [available, on])

  const value = useMemo(
    () => ({ available, on, saved: onAccount !== null, setOn, showList: () => setListOpen(true) }),
    [available, on, onAccount, setOn]
  )

  return (
    <ShortcutsContext.Provider value={value}>
      {children}
      {listOpen && <ShortcutList on={on} onClose={() => setListOpen(false)} />}
    </ShortcutsContext.Provider>
  )
}

export function useShortcuts() {
  return useContext(ShortcutsContext)
}

function ShortcutList({ on, onClose }) {
  return (
    <Sheet title="Keyboard shortcuts" onClose={onClose}>
      <dl className="shortcut-list">
        {SHORTCUTS.map(({ keys, does }) => (
          <div key={does} className="shortcut-row">
            <dt>
              {keys.map((k) => (
                <kbd key={k}>{k}</kbd>
              ))}
            </dt>
            <dd>{does}</dd>
          </div>
        ))}
      </dl>
      <p className="muted" style={{ fontSize: 14 }}>
        {on ? "Shortcuts don't run while you're typing. " : 'Shortcuts are turned off. '}
        <Link to="/settings#shortcuts" onClick={onClose}>
          {on ? 'Turn them off in Settings' : 'Turn them on in Settings'}
        </Link>
        .
      </p>
    </Sheet>
  )
}
