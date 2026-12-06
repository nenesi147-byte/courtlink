import { onStorageChoice, recallItem, rememberItem } from './storage.js'

// The welcome message for visitors who aren't logged in. Closing it is remembered for the rest of
// the visit (until the tab closes), which needs no consent. If the person allowed CourtLink to
// remember settings, it's also remembered on later visits.

const KEY = 'courtlink-welcome'
const listeners = new Set()
let open = false

function closedThisVisit() {
  try {
    return sessionStorage.getItem(KEY) === 'closed'
  } catch {
    return false
  }
}

export function welcomeClosed() {
  return closedThisVisit() || recallItem(KEY) === 'closed'
}

export function closeWelcome() {
  try {
    sessionStorage.setItem(KEY, 'closed')
  } catch {
    // Storage blocked: it shows again on the next page load.
  }
  rememberItem(KEY, 'closed')
}

// Someone who closed the welcome message and then allows settings to be remembered won't see it again.
onStorageChoice((choice) => {
  if (choice === 'all' && closedThisVisit()) rememberItem(KEY, 'closed')
})

// Whether the welcome message is on screen, so the storage notice can wait until it's gone.
export function welcomeOpen() {
  return open
}

export function setWelcomeOpen(value) {
  open = value
  listeners.forEach((fn) => fn(value))
}

export function onWelcomeOpen(fn) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}
