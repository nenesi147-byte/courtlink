// Game dates are worked out from today's date, so the demo never shows stale days.

const DAY_MS = 24 * 60 * 60 * 1000

function startOfDay(date) {
  const d = new Date(date)
  d.setHours(0, 0, 0, 0)
  return d
}

// `dayOffset` is days from today (0 is today). `start` is a 24 hour time like '18:30'.
export function gameStart(dayOffset, start, now = new Date()) {
  const d = startOfDay(now)
  d.setDate(d.getDate() + dayOffset)
  const [hours, minutes] = start.split(':').map(Number)
  d.setHours(hours, minutes, 0, 0)
  return d
}

export function daysFromToday(date, now = new Date()) {
  return Math.round((startOfDay(date) - startOfDay(now)) / DAY_MS)
}

// "Today", "Tomorrow", then "Sun 7 Dec".
export function dayLabel(date, now = new Date()) {
  const diff = daysFromToday(date, now)
  if (diff === 0) return 'Today'
  if (diff === 1) return 'Tomorrow'
  return date.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
}

export function timeLabel(date) {
  return date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
}

export function timeOfDay(date) {
  const h = date.getHours()
  if (h < 12) return 'Morning'
  if (h < 17) return 'Afternoon'
  return 'Evening'
}

export function isWeekend(date) {
  const day = date.getDay()
  return day === 0 || day === 6
}
