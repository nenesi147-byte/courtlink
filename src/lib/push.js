import { supabase } from './supabase.js'
import { onBeforeSignOut } from './auth.jsx'

// Phone and browser notifications (web push). Turning them on asks the browser for permission,
// signs this device up, and tells CourtLink where to send. Turning them off undoes both.

function isIos() {
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
}

function isInstalled() {
  return window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true
}

// 'ok', 'ios-home-screen' (iPhone needs CourtLink on the Home Screen first) or 'unsupported'.
export function pushSupport() {
  const ok = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
  if (ok) return 'ok'
  return isIos() && !isInstalled() ? 'ios-home-screen' : 'unsupported'
}

export function permission() {
  return 'Notification' in window ? Notification.permission : 'default'
}

function keyBytes(base64url) {
  const padded = (base64url + '='.repeat((4 - (base64url.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/')
  const raw = atob(padded)
  return Uint8Array.from(raw, (c) => c.charCodeAt(0))
}

export async function thisDeviceSubscription() {
  if (pushSupport() !== 'ok') return null
  const reg = await navigator.serviceWorker.getRegistration('/')
  return reg ? reg.pushManager.getSubscription() : null
}

export async function turnOn() {
  const answer = await Notification.requestPermission()
  if (answer !== 'granted') throw new Error(answer === 'denied' ? 'blocked' : 'not-allowed')
  const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' })
  await navigator.serviceWorker.ready
  const { data: key, error } = await supabase.rpc('push_public_key')
  if (error || !key) throw new Error('not-ready')
  let sub = await reg.pushManager.getSubscription()
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key) })
  const json = sub.toJSON()
  const saved = await supabase.rpc('save_push_subscription', { p_endpoint: json.endpoint, p_p256dh: json.keys.p256dh, p_auth: json.keys.auth })
  if (saved.error) {
    await sub.unsubscribe().catch(() => {})
    throw new Error('not-saved')
  }
}

export async function turnOff() {
  const sub = await thisDeviceSubscription()
  if (!sub) return
  await supabase.rpc('remove_push_subscription', { p_endpoint: sub.endpoint })
  await sub.unsubscribe().catch(() => {})
}

export const PUSH_ERRORS = {
  blocked: 'Notifications are blocked for CourtLink in this browser. Allow them in the browser or phone settings, then try again.',
  'not-allowed': "Notifications weren't allowed. Tap the button again and choose Allow.",
  'not-ready': "Notifications aren't ready on CourtLink yet. Try again in a minute.",
  'not-saved': "This device couldn't be saved for notifications. Try again.",
}

// Logging out turns notifications off on this device, so the next person using it doesn't get yours.
onBeforeSignOut(() => turnOff())
