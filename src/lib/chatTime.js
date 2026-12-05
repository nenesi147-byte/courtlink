import { daysFromToday, timeLabel } from './dates.js'

// Chat times are shown in your own time zone.
export const MY_ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'

// The day a message was sent, as a key for grouping.
export function dayKey(date) {
  return date.toLocaleDateString('en-CA', { timeZone: MY_ZONE })
}

// The line between days in a chat: "Today", "Yesterday", "Thursday", then "Thu 3 Dec".
export function dividerLabel(date, now = new Date()) {
  const diff = daysFromToday(date, MY_ZONE, now)
  if (diff === 0) return 'Today'
  if (diff === -1) return 'Yesterday'
  if (diff > -7 && diff < 0) return date.toLocaleDateString('en-GB', { weekday: 'long', timeZone: MY_ZONE })
  const sameYear = dayKey(date).slice(0, 4) === dayKey(now).slice(0, 4)
  return date.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: sameYear ? undefined : 'numeric', timeZone: MY_ZONE })
}

export function shortTime(date) {
  return timeLabel(date, MY_ZONE)
}

// "Saturday 5 December 2026 at 11:03 PM"
export function fullStamp(date) {
  const day = date.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: MY_ZONE })
  return `${day} at ${shortTime(date)}`
}
