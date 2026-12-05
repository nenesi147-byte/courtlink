import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { DEFAULT_COURT_FILTERS, DEFAULT_GAME_FILTERS } from './filters.js'
import { useData } from './data.jsx'
import { useAuth } from './auth.jsx'

// The search area and filters are shared by Explore and the Map,
// so choosing an area on one keeps it on the other.

const SearchContext = createContext(null)
const KEY = 'courtlink-search-area'

function loadArea() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY))
    if (saved && typeof saved.city === 'string' && Array.isArray(saved.areas)) return { ...saved, saved: true }
  } catch (e) {
    // Nothing saved yet.
  }
  return { city: 'harbor', areas: [], saved: false }
}

export function SearchProvider({ children }) {
  const { cities, ready } = useData()
  const { privateProfile } = useAuth()
  const [area, setArea] = useState(loadArea)
  const [tab, setTab] = useState('games')
  const [gameFilters, setGameFilters] = useState(DEFAULT_GAME_FILTERS)
  const [courtFilters, setCourtFilters] = useState(DEFAULT_COURT_FILTERS)
  const usedHomeArea = useRef(false)

  useEffect(() => {
    if (!area.saved) return
    try {
      localStorage.setItem(KEY, JSON.stringify({ city: area.city, areas: area.areas }))
    } catch (e) {
      // Fine to skip.
    }
  }, [area])

  // Ignore a saved city or area that no longer exists.
  useEffect(() => {
    if (!ready || cities.length === 0) return
    const city = cities.find((c) => c.id === area.city)
    if (!city) setArea({ city: cities[0].id, areas: [], saved: area.saved })
    else if (area.areas.some((a) => !city.areas.includes(a)))
      setArea({ ...area, areas: area.areas.filter((a) => city.areas.includes(a)) })
  }, [ready, cities, area])

  // Someone who hasn't picked an area yet starts in their private home area.
  useEffect(() => {
    if (usedHomeArea.current || area.saved || !privateProfile?.home_city) return
    usedHomeArea.current = true
    setArea({ city: privateProfile.home_city, areas: privateProfile.home_area ? [privateProfile.home_area] : [], saved: false })
  }, [privateProfile, area.saved])

  const value = {
    city: area.city,
    areas: area.areas,
    setCity: (city) => setArea({ city, areas: [], saved: true }),
    toggleArea: (name) =>
      setArea((prev) => ({
        city: prev.city,
        areas: prev.areas.includes(name) ? prev.areas.filter((a) => a !== name) : prev.areas.concat(name),
        saved: true,
      })),
    clearAreas: () => setArea((prev) => ({ city: prev.city, areas: [], saved: true })),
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
