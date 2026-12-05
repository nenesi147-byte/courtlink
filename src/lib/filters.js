// Search and filter rules for games and courts.
// Every detail is a fixed choice, so filtering is a simple comparison.
import { daysFromToday, isWeekend } from './dates.js'

export const GAME_FILTERS = [
  { key: 'date', label: 'Date', options: ['Any', 'Today', 'Tomorrow', 'This weekend'] },
  { key: 'time', label: 'Time of day', options: ['Any', 'Morning', 'Afternoon', 'Evening'] },
  { key: 'format', label: 'Format', options: ['Any', '1v1', '3v3', '4v4', '5v5'] },
  { key: 'skill', label: 'Skill level', options: ['Any', 'Beginner', 'Intermediate', 'Advanced', 'All levels'] },
  { key: 'cost', label: 'Cost', options: ['Any', 'Free', 'Paid'] },
  { key: 'courtType', label: 'Court type', options: ['Any', 'Indoor', 'Outdoor'] },
]

export const COURT_FILTERS = [
  { key: 'type', label: 'Type', options: ['Any', 'Indoor', 'Outdoor'] },
  { key: 'cost', label: 'Cost', options: ['Any', 'Free', 'Paid'] },
  { key: 'size', label: 'Court size', options: ['Any', 'Full court', 'Half court'] },
  { key: 'surface', label: 'Surface', options: ['Any', 'Concrete', 'Asphalt', 'Wood', 'Sports tiles'] },
]

export const FACILITIES = ['Lights', 'Restrooms', 'Drinking water', 'Parking', 'Seating', 'Changing rooms']

export const DEFAULT_GAME_FILTERS = { date: 'Any', time: 'Any', format: 'Any', skill: 'Any', cost: 'Any', courtType: 'Any', openOnly: true }
export const DEFAULT_COURT_FILTERS = { type: 'Any', cost: 'Any', size: 'Any', surface: 'Any', facilities: [], upcomingOnly: false }

export function sortGames(games) {
  return games.slice().sort((a, b) => a.startsAt - b.startsAt)
}

// A place is { country, region, city, areas }. Only the country is required.
export function inPlace(court, place) {
  if (place.city) return court.city === place.city
  if (place.region) return court.region === place.region
  return court.country === place.country
}

// Lower case, no accents, and only letters and numbers, so "Mó-Arena" and "mo arena" match.
const fold = (s) =>
  String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()

// Courts whose name or area contains every word typed, from any place. Names that start with
// what was typed come first, then courts in the chosen place, then the rest by name.
export function findCourtsByName(courts, query, place, placeName) {
  const words = fold(query).split(' ').filter(Boolean)
  if (!words.length) return []
  const typed = words.join(' ')
  return courts
    .map((court) => {
      const name = fold(court.name)
      const all = `${name} ${fold(court.area)} ${fold(placeName(court))}`
      if (!words.every((w) => all.includes(w))) return null
      const rank = name.startsWith(typed) ? 0 : name.split(' ').some((w) => w.startsWith(words[0])) ? 1 : words.every((w) => name.includes(w)) ? 2 : 3
      return { court, rank, away: inPlace(court, place) ? 0 : 1 }
    })
    .filter(Boolean)
    .sort((a, b) => a.rank - b.rank || a.away - b.away || a.court.name.localeCompare(b.court.name))
    .map((x) => x.court)
}

export function inSearchArea(court, place) {
  return inPlace(court, place) && (place.areas.length === 0 || place.areas.includes(court.area))
}

function dayMatches(filter, game, now) {
  const days = daysFromToday(game.startsAt, game.timezone, now)
  if (filter === 'Today') return days === 0
  if (filter === 'Tomorrow') return days === 1
  if (filter === 'This weekend') return isWeekend(game.startsAt, game.timezone) && days < 7
  return true
}

export function filterGames(games, courtById, { place, filters }, now = new Date()) {
  return sortGames(
    games.filter((game) => {
      const court = courtById(game.court)
      if (!court || !inSearchArea(court, place)) return false
      if (game.startsAt <= now) return false
      if (!dayMatches(filters.date, game, now)) return false
      if (filters.time !== 'Any' && game.slot !== filters.time) return false
      if (filters.format !== 'Any' && game.format !== filters.format) return false
      if (filters.skill !== 'Any' && game.skill !== filters.skill) return false
      if (filters.cost === 'Free' && !game.isFree) return false
      if (filters.cost === 'Paid' && game.isFree) return false
      if (filters.courtType !== 'Any' && court.type !== filters.courtType) return false
      if (filters.openOnly && game.open <= 0) return false
      return true
    })
  )
}

export function filterCourts(courts, upcomingCount, { place, filters }) {
  return courts.filter((court) => {
    if (!inSearchArea(court, place)) return false
    if (filters.type !== 'Any' && court.type !== filters.type) return false
    if (filters.cost === 'Free' && !court.isFree) return false
    if (filters.cost === 'Paid' && court.isFree !== false) return false
    if (filters.size !== 'Any' && court.size !== filters.size) return false
    if (filters.surface !== 'Any' && court.surface !== filters.surface) return false
    if (!filters.facilities.every((f) => court.facilities.includes(f))) return false
    if (filters.upcomingOnly && upcomingCount(court.id) === 0) return false
    return true
  })
}

export function countGameFilters(f) {
  return GAME_FILTERS.filter((g) => f[g.key] !== 'Any').length + (f.openOnly ? 0 : 1)
}

export function countCourtFilters(f) {
  return COURT_FILTERS.filter((g) => f[g.key] !== 'Any').length + f.facilities.length + (f.upcomingOnly ? 1 : 0)
}
