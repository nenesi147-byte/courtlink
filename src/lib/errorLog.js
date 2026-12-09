import { supabase } from './supabase.js'

// Records errors people hit so admins can see them under Review → Errors.
// Only the error, the page path, a short browser name and the site version are sent. The database
// leaves out anything after ? or # in the address, and hides anything that looks like an email.

/* global __APP_VERSION__ */
export const APP_VERSION = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : 'dev'

const MAX_PER_VISIT = 10
const sent = new Set()

// Errors that come from a dropped connection, a browser add-on or the browser itself, not from CourtLink.
const IGNORE = [
  /ResizeObserver loop/i,
  /^Script error\.?$/i,
  /Failed to fetch$/i,
  /^Load failed$/i,
  /NetworkError when attempting to fetch/i,
  /network error/i,
  /AbortError|The user aborted a request|signal is aborted/i,
]

export function browserName() {
  const ua = navigator.userAgent || ''
  const os = /Android/.test(ua) ? 'Android' : /iPhone|iPad|iPod/.test(ua) ? 'iPhone' : /Mac OS X/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : /Linux/.test(ua) ? 'Linux' : 'Other'
  const pick = (re, name) => {
    const m = ua.match(re)
    return m ? `${name} ${m[1]}` : null
  }
  const app =
    pick(/SamsungBrowser\/(\d+)/, 'Samsung Internet') ||
    pick(/OPR\/(\d+)/, 'Opera') ||
    pick(/Edg\w*\/(\d+)/, 'Edge') ||
    pick(/Firefox\/(\d+)/, 'Firefox') ||
    pick(/FxiOS\/(\d+)/, 'Firefox') ||
    pick(/CriOS\/(\d+)/, 'Chrome') ||
    pick(/Chrome\/(\d+)/, 'Chrome') ||
    pick(/Version\/(\d+)[\d.]* .*Safari/, 'Safari') ||
    'Browser'
  return `${app} on ${os}`
}

export function logError(error, componentStack) {
  try {
    const message = String((error && (error.message || error.reason)) || error || '').slice(0, 500)
    const stack = String((error && error.stack) || componentStack || '').slice(0, 4000)
    if (!message.trim() || IGNORE.some((re) => re.test(message))) return
    if (/(chrome|moz|safari|safari-web)-extension:\/\//.test(stack)) return
    const key = message + '|' + stack.slice(0, 200)
    if (sent.has(key) || sent.size >= MAX_PER_VISIT) return
    sent.add(key)
    supabase
      .rpc('log_client_error', {
        p_message: message,
        p_stack: stack || null,
        p_page: window.location.pathname,
        p_browser: browserName(),
        p_version: APP_VERSION,
      })
      .then(
        () => {},
        () => {}
      )
  } catch {
    // Never let the error log cause an error of its own.
  }
}

// After a new version goes live, a page opened earlier can't find its old files. Reload once to get the new ones.
function reloadForNewVersion() {
  try {
    const last = Number(sessionStorage.getItem('courtlink-reloaded-at') || 0)
    if (Date.now() - last < 30000) return false
    sessionStorage.setItem('courtlink-reloaded-at', String(Date.now()))
  } catch {
    return false
  }
  window.location.reload()
  return true
}

export const isStaleVersionError = (error) =>
  /dynamically imported module|Importing a module script failed|error loading dynamically imported module|Unable to preload CSS/i.test(String(error?.message || error || ''))

export function handleStaleVersion(error) {
  return isStaleVersionError(error) && reloadForNewVersion()
}

export function startErrorLog() {
  window.addEventListener('error', (e) => {
    if (handleStaleVersion(e.error || e.message)) return
    logError(e.error || e.message)
  })
  window.addEventListener('unhandledrejection', (e) => {
    if (handleStaleVersion(e.reason)) return
    logError(e.reason)
  })
  window.addEventListener('vite:preloadError', (e) => {
    if (reloadForNewVersion()) e.preventDefault()
  })
}
