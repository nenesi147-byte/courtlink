// Game times are shown in the city's own time zone, so a 7 PM game reads 7 PM wherever you are.

const DAY_MS = 24 * 60 * 60 * 1000
const formatters = new Map()

function formatter(timeZone, options) {
  const key = timeZone + JSON.stringify(options)
  if (!formatters.has(key)) formatters.set(key, new Intl.DateTimeFormat('en-CA', { timeZone, ...options }))
  return formatters.get(key)
}

function parts(date, timeZone) {
  const list = formatter(timeZone, { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' }).formatToParts(date)
  return Object.fromEntries(list.map((p) => [p.type, p.value]))
}

function dayNumber(date, timeZone) {
  const p = parts(date, timeZone)
  return Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day)) / DAY_MS
}

export function daysFromToday(date, timeZone, now = new Date()) {
  return dayNumber(date, timeZone) - dayNumber(now, timeZone)
}

// "Today", "Tomorrow", then "Sun 7 Dec".
export function dayLabel(date, timeZone, now = new Date()) {
  const diff = daysFromToday(date, timeZone, now)
  if (diff === 0) return 'Today'
  if (diff === 1) return 'Tomorrow'
  return date.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone })
}

export function timeLabel(date, timeZone) {
  return date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone })
}

export function timeOfDay(date, timeZone) {
  const h = Number(parts(date, timeZone).hour)
  if (h < 12) return 'Morning'
  if (h < 17) return 'Afternoon'
  return 'Evening'
}

export function isWeekend(date, timeZone) {
  const day = date.toLocaleDateString('en-US', { weekday: 'short', timeZone })
  return day === 'Sat' || day === 'Sun'
}

// Whole years between a birth date ('YYYY-MM-DD') and today.
export function ageFrom(dateOfBirth, today = new Date()) {
  const [y, m, d] = String(dateOfBirth).split('-').map(Number)
  if (!y || !m || !d) return null
  let age = today.getFullYear() - y
  if (today.getMonth() + 1 < m || (today.getMonth() + 1 === m && today.getDate() < d)) age -= 1
  return age
}
