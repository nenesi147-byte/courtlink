import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { supabase } from './supabase.js'
import { useAuth } from './auth.jsx'
import { dayLabel, timeLabel, timeOfDay } from './dates.js'

// Loads cities, courts and upcoming games from the database once, and again when someone
// signs in or out (teens see fewer games, so the list depends on who is asking).

const DataContext = createContext(null)

const AGE_LABELS = { adults: 'Adults only', '13plus': 'Open to 13 and over' }

function toCity(row) {
  return {
    id: row.id,
    name: row.name,
    currency: row.currency,
    timezone: row.timezone,
    center: [row.center_lng, row.center_lat],
    zoom: row.zoom,
    areas: row.areas || [],
  }
}

const TYPE_LABELS = { 'Not confirmed': 'Type not confirmed' }

function toCourt(row) {
  return {
    id: row.id,
    city: row.city_id,
    area: row.area,
    name: row.name,
    type: row.court_type,
    typeLabel: TYPE_LABELS[row.court_type] || row.court_type,
    cost: row.cost_label,
    isFree: row.is_free,
    locationNote: row.location_note || '',
    source: row.source || null,
    photoPath: row.photo_path || null,
    addedBy: row.added_by || null,
    size: row.size,
    surface: row.surface,
    hours: row.hours,
    facilities: row.facilities || [],
    coords: [row.lng, row.lat],
    managerName: row.manager?.display_name || row.manager_label || null,
  }
}

function toGame(row, timezone) {
  const startsAt = new Date(row.starts_at)
  return {
    id: row.id,
    court: row.court_id,
    startsAt,
    day: dayLabel(startsAt, timezone),
    time: timeLabel(startsAt, timezone),
    slot: timeOfDay(startsAt, timezone),
    timezone,
    format: row.format,
    skill: row.skill,
    cost: row.cost_label,
    isFree: row.is_free,
    open: row.spots_total - row.spots_filled,
    total: row.spots_total,
    ageRule: row.age_rule,
    age: AGE_LABELS[row.age_rule] || row.age_rule,
    organizer: row.organizer ? { id: row.organizer.id, name: row.organizer.display_name } : null,
    hostName: row.host_name,
  }
}

async function loadAll() {
  const since = new Date(Date.now() - 6 * 60 * 60 * 1000).toISOString()
  const [cities, courts, games] = await Promise.all([
    supabase.from('cities').select('*').order('sort_order'),
    supabase.from('courts').select('*, manager:profiles(display_name)').order('name'),
    supabase
      .from('games')
      .select('*, organizer:profiles(id, display_name)')
      .eq('status', 'open')
      .gte('starts_at', since)
      .order('starts_at'),
  ])
  const failed = [cities, courts, games].find((r) => r.error)
  if (failed) throw failed.error

  // Leftover sample rows from the demo days are skipped until they're deleted from the database.
  const cityList = cities.data.filter((c) => !c.is_sample).map(toCity)
  const cityIds = new Set(cityList.map((c) => c.id))
  const courtList = courts.data.filter((c) => cityIds.has(c.city_id)).map(toCourt)
  const courtIds = new Set(courtList.map((c) => c.id))
  const zoneByCourt = new Map(
    courtList.map((c) => [c.id, cityList.find((city) => city.id === c.city)?.timezone || 'UTC'])
  )
  const gameList = games.data.filter((g) => !g.is_sample && courtIds.has(g.court_id)).map((g) => toGame(g, zoneByCourt.get(g.court_id) || 'UTC'))
  return { cities: cityList, courts: courtList, games: gameList }
}

export function DataProvider({ children }) {
  const { ready: authReady, user } = useAuth()
  const [state, setState] = useState({ status: 'loading', cities: [], courts: [], games: [], error: null })
  const userId = user?.id ?? null

  const load = useCallback(async () => {
    setState((s) => ({ ...s, status: s.cities.length ? 'refreshing' : 'loading', error: null }))
    try {
      const data = await loadAll()
      setState({ status: 'ready', ...data, error: null })
    } catch (error) {
      setState((s) => ({ ...s, status: 'error', error }))
    }
  }, [])

  useEffect(() => {
    if (authReady) load()
  }, [authReady, userId, load])

  const value = useMemo(() => {
    const now = () => new Date()
    const cityById = (id) => state.cities.find((c) => c.id === id) || state.cities[0] || null
    const courtById = (id) => state.courts.find((c) => c.id === id)
    const gameById = (id) => state.games.find((g) => g.id === id)
    const isUpcoming = (game) => game.startsAt > now()
    const upcomingGamesAt = (courtId) => state.games.filter((g) => g.court === courtId && isUpcoming(g))
    return { ...state, realCities: state.cities, ready: state.status === 'ready' || state.status === 'refreshing', reload: load, cityById, courtById, gameById, isUpcoming, upcomingGamesAt }
  }, [state, load])

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>
}

export function useData() {
  return useContext(DataContext)
}
