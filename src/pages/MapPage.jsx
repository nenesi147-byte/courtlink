import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { COURTS, GAMES, cityById, courtById } from '../data/sample.js'
import { inSearchArea } from '../lib/filters.js'
import { useSearch } from '../lib/search.jsx'
import SearchArea from '../components/SearchArea.jsx'
const CourtMap = lazy(() => import('../components/CourtMap.jsx'))

export default function MapPage() {
  const search = useSearch()
  const city = cityById(search.city)
  const [pick, setPick] = useState(null)

  useEffect(() => setPick(null), [search.city])

  const cityCourts = useMemo(() => COURTS.filter((c) => c.city === search.city), [search.city])
  const faded = useCallback((court) => !inSearchArea(court, search.city, search.areas), [search.city, search.areas])
  const picked = pick ? courtById(pick) : null
  const upcoming = picked ? GAMES.filter((g) => g.court === picked.id).length : 0

  return (
    <div className="page">
      <SearchArea />
      <div className="map-box">
        <Suspense fallback={null}>
          <CourtMap courts={cityCourts} center={city.center} zoom={city.zoom} selectedId={pick} onSelect={setPick} faded={faded} />
        </Suspense>
      </div>
      {picked ? (
        <div className="card">
          <span className="card-title">{picked.name}</span>
          <span className="card-sub">
            {picked.area}, {city.name} · {picked.type} · {picked.cost}
          </span>
          <span className="card-when">{upcoming ? `${upcoming} upcoming ${upcoming === 1 ? 'game' : 'games'}` : 'No games scheduled yet'}</span>
          <Link className="btn btn-primary" to={`/courts/${picked.id}`}>
            View court
          </Link>
        </div>
      ) : (
        <p className="muted">Tap a pin to see a court. Courts outside your chosen areas are faded. No live location is needed: the map opens on the area you choose.</p>
      )}
    </div>
  )
}
