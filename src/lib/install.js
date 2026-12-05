import { useSyncExternalStore } from 'react'

// Adding CourtLink to the home screen.
// Android and computer browsers that allow it get a one-tap Install. iPhones (and Android browsers that
// haven't offered it yet) get short steps instead. Once CourtLink is installed, nothing is offered.

let offer = null // the browser's install offer, kept until the person taps Install
let installed = false
const listeners = new Set()

function runningInstalled() {
  try {
    return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true
  } catch {
    return false
  }
}

export function devicePlatform() {
  const ua = navigator.userAgent || ''
  if (/iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) return 'ios'
  if (/Android/.test(ua)) return 'android'
  return 'other'
}

function read() {
  const platform = devicePlatform()
  const done = installed || runningInstalled()
  const canPrompt = Boolean(offer) && !done
  // Steps can be shown on phones; computers only get Install when the browser offers it.
  const available = !done && (canPrompt || platform === 'ios' || platform === 'android')
  return { installed: done, canPrompt, platform, available }
}

let state = read()
function changed() {
  state = read()
  listeners.forEach((fn) => fn())
}

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    // Keep the offer for CourtLink's own button instead of the browser's banner.
    e.preventDefault()
    offer = e
    changed()
  })
  window.addEventListener('appinstalled', () => {
    installed = true
    offer = null
    changed()
  })
}

// Asks the browser to install. Returns 'accepted', 'dismissed' or 'unavailable'.
export async function promptInstall() {
  if (!offer) return 'unavailable'
  const e = offer
  offer = null
  changed()
  try {
    await e.prompt()
    const { outcome } = await e.userChoice
    if (outcome === 'accepted') installed = true
    changed()
    return outcome
  } catch {
    changed()
    return 'unavailable'
  }
}

function subscribe(fn) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

export function useInstall() {
  return useSyncExternalStore(subscribe, () => state)
}

// Starts the background helper on every visit (it was only started for notifications before).
// It shows a proper page when someone opens CourtLink without a connection, and browsers need it
// before they'll offer one-tap Install.
export function startBackgroundHelper() {
  if (!('serviceWorker' in navigator) || !import.meta.env.PROD) return
  const go = () => navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {})
  if (document.readyState === 'complete') go()
  else window.addEventListener('load', go, { once: true })
}
