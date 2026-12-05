import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { DEFAULT_COURT_FILTERS, DEFAULT_GAME_FILTERS } from './filters.js'
import { useData } from './data.jsx'
import { useAuth } from './auth.jsx'
import { guessCountry } from './timezoneCountries.js'
import { onStorageChoice, rememberItem } from './storage.js'

// The search area and filters are shared by Explore, the Map and Create a game,
// so choosing a place on one keeps it on the others.
// A search area is a country, then optionally a state, a city and some neighbourhoods.

const SearchContext = createContext(null)
const KEY = 'courtlink-search-place'
const EMPTY = { country: '', region: '', city: '', areas: [] }

function loadPlace() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY))
    if (saved && typeof saved.country === 'string' && saved.country && Array.isArray(saved.areas)) {
      return { ...EMPTY, ...saved, saved: true }
    }
  } catch (e) {
    // Nothing saved yet.
  }
  return { ...EMPTY, saved: false }
}

export function SearchProvider({ children }) {
  const data = useData()
  const { privateProfile } = useAuth()
  const [place, setPlace] = useState(loadPlace)
  const [tab, setTab] = useState('games')
  const [gameFilters, setGameFilters] = useState(DEFAULT_GAME_FILTERS)
  const [courtFilters, setCourtFilters] = useState(DEFAULT_COURT_FILTERS)
  const usedHome = useRef(false)

  useEffect(() => {
    if (!place.saved) return
    // Remembered only if the person allowed it in the storage notice.
    const { country, region, city, areas } = place
    const save = () => rememberItem(KEY, JSON.stringify({ country, region, city, areas }))
    save()
    return onStorageChoice(save)
  }, [place])

  // Someone who hasn't picked a place yet starts in their private home place.
  useEffect(() => {
    if (usedHome.current || place.saved || !privateProfile?.home_region) return
    const region = data.regionById(privateProfile.home_region)
    if (!region) {
      data.loadRegion(privateProfile.home_region).catch(() => {})
      return
    }
    usedHome.current = true
    setPlace({
      country: region.country,
      region: region.id,
      city: privateProfile.home_city || '',
      areas: privateProfile.home_area ? [privateProfile.home_area] : [],
      saved: false,
    })
  }, [privateProfile, place.saved, data])

  // A first visit starts in the country of the device's time zone (no location is used), or Nigeria.
  useEffect(() => {
    if (!data.ready || data.countries.length === 0) return
    if (place.country && data.countryByCode(place.country)) return
    const guess = guessCountry()
    const country = data.countryByCode(guess) ? guess : data.countryByCode('NG') ? 'NG' : data.countries[0].code
    // The home place may have been set in the same moment; it wins.
    setPlace((p) => (p.country && data.countryByCode(p.country) ? p : { ...EMPTY, country, saved: p.saved }))
  }, [data, place.country])

  // Load the names of the chosen state and city, and drop them if they no longer exist.
  useEffect(() => {
    if (!data.ready) return
    if (place.region) data.loadRegions(place.country).catch(() => {})
    if (place.region && place.city) data.loadCities(place.region).catch(() => {})
  }, [data, place.country, place.region, place.city])
  const regionList = place.country ? data.regionsOf(place.country) : null
  const cityList = place.region ? data.citiesOf(place.region) : null
  useEffect(() => {
    if (place.region && regionList && !regionList.some((r) => r.id === place.region)) {
      setPlace((p) => ({ ...p, region: '', city: '', areas: [] }))
    } else if (place.city && cityList && !cityList.some((c) => c.id === place.city)) {
      setPlace((p) => ({ ...p, city: '', areas: [] }))
    }
  }, [regionList, cityList, place.region, place.city])

  const value = {
    country: place.country,
    region: place.region,
    city: place.city,
    areas: place.areas,
    place,
    setPlace: ({ country = '', region = '', city = '' }) => setPlace({ country, region, city, areas: [], saved: true }),
    toggleArea: (name) =>
      setPlace((prev) => ({
        ...prev,
        areas: prev.areas.includes(name) ? prev.areas.filter((a) => a !== name) : prev.areas.concat(name),
        saved: true,
      })),
    clearAreas: () => setPlace((prev) => ({ ...prev, areas: [], saved: true })),
    tab,
    setTab,
    gameFilters,
    setGameFilter: (key, val) => setGameFilters((prev) => ({ ...prev, [key]: val })),
    courtFilters,
    setCourtFilter: (key, val) => setCourtFilters((prev) => ({ ...prev, [key]: val })),
    clearFilters: () => {
      if (tab === 'games') setGameFilters(DEFAULT_GAME_FILTERS)
      else setCourtFilters(DEFAULT_COURT_FILTERS)
    },
  }

  return <SearchContext.Provider value={value}>{children}</SearchContext.Provider>
}

export function useSearch() {
  return useContext(SearchContext)
}
