import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { supabase } from './supabase.js'
import { useAuth } from './auth.jsx'
import { dayLabel, timeLabel, timeOfDay } from './dates.js'

// Loads countries, courts and upcoming games once, and again when someone signs in or out
// (teens see fewer games, so the list depends on who is asking).
// States and cities are many, so they load only when someone opens a country or a state.

const DataContext = createContext(null)

const AGE_LABELS = { adults: 'Adults only', '13plus': 'Open to 13 and over' }
const TYPE_LABELS = { 'Not confirmed': 'Type not confirmed' }

// A country's flag, made from its two letter code.
export function flagOf(code) {
  return String(code || '')
    .toUpperCase()
    .replace(/[A-Z]/g, (ch) => String.fromCodePoint(0x1f1e6 + ch.charCodeAt(0) - 65))
}

function toCountry(row) {
  return {
    code: row.code,
    name: row.name,
    regionLabel: row.region_label,
    currency: row.currency,
    center: [row.center_lng, row.center_lat],
    bbox: row.bbox,
    flag: flagOf(row.code),
  }
}

function toRegion(row) {
  return {
    id: row.id,
    country: row.country_code,
    name: row.name,
    timezone: row.timezone,
    center: [row.center_lng, row.center_lat],
    bbox: row.bbox,
  }
}

function toCity(row) {
  return {
    id: row.id,
    name: row.name,
    country: row.country_code,
    region: row.region_id,
    currency: row.currency,
    timezone: row.timezone,
    center: [row.center_lng, row.center_lat],
    zoom: row.zoom,
    areas: row.areas || [],
    population: row.population || 0,
    isCapital: Boolean(row.is_capital),
  }
}

function toCourt(row, region) {
  return {
    id: row.id,
    country: region?.country || null,
    region: row.region_id,
    city: row.city_id || null,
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
    // Stars from players: how many ratings, and their average (null when there are none).
    needsApproval: Boolean(row.games_need_approval),
    rating: { count: row.rating_count || 0, average: row.rating_avg == null ? null : Number(row.rating_avg) },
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
    organizer: row.organizer
      ? { id: row.organizer.id, name: row.organizer.display_name, courtId: row.organizer.home_court_id, courtName: row.organizer.home_court_name, photo: row.organizer.photo_path || null }
      : null,
    editedAt: row.edited_at ? new Date(row.edited_at) : null,
    cancelledBy: row.cancelled_by || null,
    cancelNote: row.cancel_note || null,
    hostName: row.host_name,
    // A game at a court whose pioneers approve games first is 'waiting' until one of them says yes.
    // Only its organizer, those pioneers and admins are sent it.
    waiting: row.status === 'pending',
    // A private game stays out of every list. Its organizer and players who asked to join are sent it,
    // and anyone with its link can open it (see openGame below).
    private: row.visibility === 'private',
  }
}

// Games that lists load: open or waiting, from six hours ago on.
const SINCE_MS = 6 * 60 * 60 * 1000
const listable = (row) => ['open', 'pending'].includes(row.status) && new Date(row.starts_at).getTime() >= Date.now() - SINCE_MS

async function loadAll() {
  const since = new Date(Date.now() - SINCE_MS).toISOString()
  const [countries, courts, games] = await Promise.all([
    supabase.from('countries').select('*').order('name'),
    supabase.from('courts').select('*, manager:profiles(display_name), region:regions(*), city:cities(*)').order('name'),
    supabase
      .from('games')
      .select('*, organizer:profiles(id, display_name, home_court_id, home_court_name, photo_path)')
      .in('status', ['open', 'pending'])
      .gte('starts_at', since)
      .order('starts_at'),
  ])
  const failed = [countries, courts, games].find((r) => r.error)
  if (failed) throw failed.error

  // The states and cities that courts are in come along with the courts.
  const regions = new Map()
  const cities = new Map()
  for (const row of courts.data) {
    if (row.region) regions.set(row.region.id, toRegion(row.region))
    if (row.city) cities.set(row.city.id, toCity(row.city))
  }
  const courtList = courts.data.map((row) => toCourt(row, regions.get(row.region_id)))
  const zoneByCourt = new Map(courtList.map((c) => [c.id, cities.get(c.city)?.timezone || regions.get(c.region)?.timezone || 'UTC']))
  const courtIds = new Set(courtList.map((c) => c.id))
  // Leftover sample games from the demo days are skipped.
  const all = games.data.filter((g) => !g.is_sample && courtIds.has(g.court_id)).map((g) => toGame(g, zoneByCourt.get(g.court_id)))
  // Lists and the map only ever show public games. Waiting ones are kept apart for the few people who can see them,
  // and so are private ones, for their organizer and the players who asked to join.
  return {
    countries: countries.data.map(toCountry),
    courts: courtList,
    games: all.filter((g) => !g.waiting && !g.private),
    waitingGames: all.filter((g) => g.waiting),
    privateGames: all.filter((g) => !g.waiting && g.private),
    zoneByCourt,
    regions,
    cities,
  }
}

export function DataProvider({ children }) {
  const { ready: authReady, user } = useAuth()
  const [state, setState] = useState({ status: 'loading', countries: [], courts: [], games: [], waitingGames: [], privateGames: [], zoneByCourt: new Map(), error: null })
  // Games opened from a link that aren't in this person's lists, such as a private game they haven't asked to join.
  const [linked, setLinked] = useState(() => new Map())
  // Places loaded so far. Kept outside the games and courts so a reload doesn't throw them away.
  const [places, setPlaces] = useState({ regions: new Map(), cities: new Map(), regionsOf: new Map(), citiesOf: new Map() })
  const loading = useRef(new Map())
  const userId = user?.id ?? null

  const addPlaces = useCallback((regionRows = [], cityRows = [], listKey = null) => {
    setPlaces((p) => {
      const regions = new Map(p.regions)
      const cities = new Map(p.cities)
      regionRows.forEach((r) => regions.set(r.id, r))
      cityRows.forEach((c) => cities.set(c.id, c))
      const next = { ...p, regions, cities }
      if (listKey?.country) next.regionsOf = new Map(p.regionsOf).set(listKey.country, regionRows.map((r) => r.id))
      if (listKey?.region) next.citiesOf = new Map(p.citiesOf).set(listKey.region, cityRows.map((c) => c.id))
      return next
    })
  }, [])

  const load = useCallback(async () => {
    setState((s) => ({ ...s, status: s.countries.length ? 'refreshing' : 'loading', error: null }))
    try {
      const { regions, cities, ...data } = await loadAll()
      addPlaces([...regions.values()], [...cities.values()])
      setState({ status: 'ready', ...data, error: null })
      // Games opened from a link are looked up again when next needed, so they're never stale.
      setLinked(new Map())
    } catch (error) {
      setState((s) => ({ ...s, status: 'error', error }))
    }
  }, [addPlaces])

  useEffect(() => {
    if (authReady) load()
  }, [authReady, userId, load])

  // After someone rates a court, its new average shows on cards straight away, without loading everything again.
  const setCourtRating = useCallback((id, rating) => {
    setState((s) => {
      const court = s.courts.find((c) => c.id === id)
      if (!court || (court.rating.count === rating.count && court.rating.average === rating.average)) return s
      return { ...s, courts: s.courts.map((c) => (c.id === id ? { ...c, rating } : c)) }
    })
  }, [])

  // Each list is fetched once; asking again while it loads waits for the same request.
  const once = useCallback((key, fetcher) => {
    if (!loading.current.has(key)) {
      const job = fetcher().catch((e) => {
        loading.current.delete(key)
        throw e
      })
      loading.current.set(key, job)
    }
    return loading.current.get(key)
  }, [])

  const loadRegions = useCallback(
    (country) =>
      once(`regions:${country}`, async () => {
        const { data, error } = await supabase.from('regions').select('*').eq('country_code', country).order('name')
        if (error) throw error
        addPlaces(data.map(toRegion), [], { country })
      }),
    [once, addPlaces]
  )

  const loadCities = useCallback(
    (region) =>
      once(`cities:${region}`, async () => {
        const { data, error } = await supabase.from('cities').select('*').eq('region_id', region).order('name')
        if (error) throw error
        addPlaces([], data.map(toCity), { region })
      }),
    [once, addPlaces]
  )

  const loadRegion = useCallback(
    (id) =>
      once(`region:${id}`, async () => {
        const { data, error } = await supabase.from('regions').select('*').eq('id', id).maybeSingle()
        if (error) throw error
        if (data) addPlaces([toRegion(data)], [])
      }),
    [once, addPlaces]
  )

  const loadCity = useCallback(
    (id) =>
      once(`city:${id}`, async () => {
        const { data, error } = await supabase.from('cities').select('*').eq('id', id).maybeSingle()
        if (error) throw error
        if (data) addPlaces([], [toCity(data)])
      }),
    [once, addPlaces]
  )

  // Opens one game from its link. Gives the game, or null when there's no such game for this person.
  const openGame = useCallback(
    async (id) => {
      const { data: row, error } = await supabase.rpc('game_by_link', { p_id: id })
      if (error) throw error
      const zone = row ? state.zoneByCourt.get(row.court_id) : null
      const game = row && zone && listable(row) ? toGame(row, zone) : null
      setLinked((m) => new Map(m).set(id, game))
      return game
    },
    [state.zoneByCourt]
  )

  const value = useMemo(() => {
    const now = () => new Date()
    const countryByCode = (code) => state.countries.find((c) => c.code === code) || null
    const regionById = (id) => places.regions.get(id) || null
    const cityById = (id) => places.cities.get(id) || null
    const regionsOf = (country) => (places.regionsOf.get(country) || null)?.map((id) => places.regions.get(id))
    const citiesOf = (region) => (places.citiesOf.get(region) || null)?.map((id) => places.cities.get(id))
    const courtById = (id) => state.courts.find((c) => c.id === id)
    const gameById = (id) =>
      state.games.find((g) => g.id === id) || state.waitingGames.find((g) => g.id === id) || state.privateGames.find((g) => g.id === id) || linked.get(id) || null
    // Whether openGame has been tried for this id: undefined while it hasn't.
    const linkedTried = (id) => linked.has(id)
    const isUpcoming = (game) => game.startsAt > now()
    const upcomingGamesAt = (courtId) => state.games.filter((g) => g.court === courtId && isUpcoming(g))
    // Where a court is, as names: "Wuse II, Abuja" or "Third Ward, Texas".
    const placeOf = (court) => {
      const city = court ? cityById(court.city) : null
      const region = court ? regionById(court.region) : null
      const country = countryByCode(court?.country || region?.country)
      return {
        city,
        region,
        country,
        name: city?.name || region?.name || '',
        timezone: city?.timezone || region?.timezone || 'UTC',
        currency: country?.currency || city?.currency || '',
      }
    }
    return {
      ...state,
      ready: state.status === 'ready' || state.status === 'refreshing',
      reload: load,
      setCourtRating,
      countryByCode,
      regionById,
      cityById,
      regionsOf,
      citiesOf,
      loadRegions,
      loadCities,
      loadRegion,
      loadCity,
      placeOf,
      courtById,
      gameById,
      openGame,
      linkedTried,
      isUpcoming,
      upcomingGamesAt,
    }
  }, [state, places, linked, load, openGame, setCourtRating, loadRegions, loadCities, loadRegion, loadCity])

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>
}

export function useData() {
  return useContext(DataContext)
}

// Makes sure a state and a city are loaded (for example a saved home place), and returns them.
export function usePlace(regionId, cityId) {
  const data = useData()
  const region = regionId ? data.regionById(regionId) : null
  const city = cityId ? data.cityById(cityId) : null
  useEffect(() => {
    if (regionId && !region) data.loadRegion(regionId).catch(() => {})
    if (cityId && !city) data.loadCity(cityId).catch(() => {})
  }, [regionId, cityId, region, city, data])
  return { region, city, country: data.countryByCode(region?.country || city?.country) }
}
