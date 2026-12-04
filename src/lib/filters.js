// Search and filter rules for games and courts.
// Every detail is a fixed choice, so filtering is a simple comparison.

export const GAME_FILTERS = [
  { key: 'date', label: 'Date', options: ['Any', 'Today', 'This weekend', 'Mon 8 Dec'] },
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

const DAY_ORDER = { Today: 0, 'Sat 6 Dec': 1, 'Sun 7 Dec': 2, 'Mon 8 Dec': 3 }
const SLOT_ORDER = { Morning: 0, Afternoon: 1, Evening: 2 }

export function sortGames(games) {
  return games.slice().sort(
    (a, b) => (DAY_ORDER[a.day] ?? 9) - (DAY_ORDER[b.day] ?? 9) || (SLOT_ORDER[a.slot] ?? 9) - (SLOT_ORDER[b.slot] ?? 9)
  )
}

export function inSearchArea(court, city, areas) {
  return court.city === city && (areas.length === 0 || areas.includes(court.area))
}

function dayMatches(filter, day) {
  if (filter === 'Any') return true
  if (filter === 'This weekend') return day === 'Sat 6 Dec' || day === 'Sun 7 Dec'
  return filter === day
}

export function filterGames(games, courtById, { city, areas, filters }) {
  return sortGames(
    games.filter((game) => {
      const court = courtById(game.court)
      if (!court || !inSearchArea(court, city, areas)) return false
      if (!dayMatches(filters.date, game.day)) return false
      if (filters.time !== 'Any' && game.slot !== filters.time) return false
      if (filters.format !== 'Any' && game.format !== filters.format) return false
      if (filters.skill !== 'Any' && game.skill !== filters.skill) return false
      if (filters.cost === 'Free' && game.cost !== 'Free') return false
      if (filters.cost === 'Paid' && game.cost === 'Free') return false
      if (filters.courtType !== 'Any' && court.type !== filters.courtType) return false
      if (filters.openOnly && game.open <= 0) return false
      return true
    })
  )
}

export function filterCourts(courts, upcomingCount, { city, areas, filters }) {
  return courts.filter((court) => {
    if (!inSearchArea(court, city, areas)) return false
    if (filters.type !== 'Any' && court.type !== filters.type) return false
    if (filters.cost === 'Free' && court.cost !== 'Free') return false
    if (filters.cost === 'Paid' && court.cost === 'Free') return false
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
