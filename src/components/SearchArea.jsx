import { useMemo } from 'react'
import { useData } from '../lib/data.jsx'
import { useSearch } from '../lib/search.jsx'
import { inPlace } from '../lib/filters.js'
import { Chip } from './Controls.jsx'
import PlacePicker from './PlacePicker.jsx'

// Neighbourhoods to filter by: a city's own list, plus any where courts are listed.
export function areaOptions(data, place) {
  if (!place.region && !place.city) return []
  const preset = place.city ? data.cityById(place.city)?.areas || [] : []
  const fromCourts = data.courts.filter((c) => inPlace(c, place)).map((c) => c.area)
  return [...new Set([...preset, ...fromCourts])].sort((a, b) => a.localeCompare(b))
}

// Pick a country, state and city, then optionally some neighbourhoods. No live location is ever used.
export default function SearchArea({ showAreas = true }) {
  const search = useSearch()
  const data = useData()
  const areas = useMemo(() => areaOptions(data, search.place), [data, search.place])
  return (
    <div className="filter-group">
      <span className="label" id="search-area-label">
        Search area
      </span>
      <PlacePicker label="Search area" value={search.place} onChange={search.setPlace} />
      {showAreas && areas.length > 0 && (
        <div className="chip-row" role="group" aria-label="Neighbourhoods">
          <Chip on={search.areas.length === 0} onClick={search.clearAreas}>
            All areas
          </Chip>
          {areas.map((name) => (
            <Chip key={name} on={search.areas.includes(name)} onClick={() => search.toggleArea(name)}>
              {name}
            </Chip>
          ))}
        </div>
      )}
    </div>
  )
}
