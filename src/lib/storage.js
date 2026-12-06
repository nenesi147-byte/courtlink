// What CourtLink may remember in this browser beyond what's needed to stay logged in.
// 'all': also remember light or dark mode, the last place searched, and whether the welcome message or the
// home screen tip was closed.
// 'essential': only the login. Nothing else is saved, and anything saved before is removed.
// Not answered yet: nothing extra is saved until the person chooses.

const CHOICE_KEY = 'courtlink-storage-choice'
const OPTIONAL_KEYS = ['courtlink-theme', 'courtlink-search-place', 'courtlink-install-tip', 'courtlink-welcome']
const listeners = new Set()

export function storageChoice() {
  try {
    const v = localStorage.getItem(CHOICE_KEY)
    return v === 'all' || v === 'essential' ? v : null
  } catch {
    return 'essential'
  }
}

export function canRemember() {
  return storageChoice() === 'all'
}

export function setStorageChoice(choice) {
  try {
    localStorage.setItem(CHOICE_KEY, choice)
    if (choice === 'essential') OPTIONAL_KEYS.forEach((k) => localStorage.removeItem(k))
  } catch {
    // Storage blocked: nothing is saved either way.
  }
  listeners.forEach((fn) => fn(choice))
}

export function onStorageChoice(fn) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

// Saves an optional setting only when the person allowed it.
export function rememberItem(key, value) {
  if (!canRemember()) return
  try {
    localStorage.setItem(key, value)
  } catch {
    // ignore
  }
}

export function recallItem(key) {
  if (!canRemember()) return null
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}
