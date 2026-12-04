import { CITIES, cityById } from '../data/sample.js'
import { useSearch } from '../lib/search.jsx'
import { Chip } from './Controls.jsx'

// Pick a city, then one or more areas. No live location is ever used.
export default function SearchArea({ showAreas = true }) {
  const search = useSearch()
  const city = cityById(search.city)
  return (
    <div className="filter-group">
      <span className="label">Search area</span>
      <div className="chip-row">
        {CITIES.map((c) => (
          <Chip key={c.id} on={c.id === search.city} onClick={() => search.setCity(c.id)}>
            {c.name}
          </Chip>
        ))}
      </div>
      {showAreas && (
        <div className="chip-row">
          <Chip on={search.areas.length === 0} onClick={search.clearAreas}>
            All areas
          </Chip>
          {city.areas.map((name) => (
            <Chip key={name} on={search.areas.includes(name)} onClick={() => search.toggleArea(name)}>
              {name}
            </Chip>
          ))}
        </div>
      )}
    </div>
  )
}
