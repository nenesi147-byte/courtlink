import { createContext, useContext, useEffect, useState } from 'react'
import { DEFAULT_COURT_FILTERS, DEFAULT_GAME_FILTERS } from './filters.js'
import { CITIES } from '../data/sample.js'

// The search area and filters are shared by Explore and the Map,
// so choosing an area on one keeps it on the other.

const SearchContext = createContext(null)
const KEY = 'courtlink-search-area'

function loadArea() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY))
    const city = saved && CITIES.find((c) => c.id === saved.city)
    // Ignore a saved city or area that no longer exists.
    if (city && Array.isArray(saved.areas)) return { city: city.id, areas: saved.areas.filter((a) => city.areas.includes(a)) }
  } catch (e) {
    // Nothing saved yet.
  }
  return { city: 'harbor', areas: [] }
}

export function SearchProvider({ children }) {
  const [area, setArea] = useState(loadArea)
  const [tab, setTab] = useState('games')
  const [gameFilters, setGameFilters] = useState(DEFAULT_GAME_FILTERS)
  const [courtFilters, setCourtFilters] = useState(DEFAULT_COURT_FILTERS)

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(area))
    } catch (e) {
      // Fine to skip.
    }
  }, [area])

  const value = {
    city: area.city,
    areas: area.areas,
    setCity: (city) => setArea({ city, areas: [] }),
    toggleArea: (name) =>
      setArea((prev) => ({
        city: prev.city,
        areas: prev.areas.includes(name) ? prev.areas.filter((a) => a !== name) : prev.areas.concat(name),
      })),
    clearAreas: () => setArea((prev) => ({ city: prev.city, areas: [] })),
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
