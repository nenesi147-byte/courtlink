import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useData } from '../lib/data.jsx'
import DataGate from '../components/DataGate.jsx'
import { inPlace, inSearchArea } from '../lib/filters.js'
import { addCourtLink, placeView } from '../lib/placeView.js'
import { useSearch } from '../lib/search.jsx'
import SearchArea from '../components/SearchArea.jsx'
import SafeMap from '../components/SafeMap.jsx'
import { useTitle } from '../lib/useTitle.js'

export default function MapPage() {
  useTitle('Map')
  return (
    <DataGate>
      <MapReady />
    </DataGate>
  )
}

function MapReady() {
  const data = useData()
  const { courts, courtById, upcomingGamesAt } = data
  const search = useSearch()
  const view = placeView(data, search.place)
  const [pick, setPick] = useState(null)
  const placeKey = `${search.country}/${search.region}/${search.city}`

  useEffect(() => setPick(null), [placeKey])

  const placeCourts = useMemo(() => courts.filter((c) => inPlace(c, search.place)), [courts, search.place])
  const faded = useCallback((court) => !inSearchArea(court, search.place), [search.place])
  const picked = pick ? courtById(pick) : null
  const upcoming = picked ? upcomingGamesAt(picked.id).length : 0

  return (
    <div className="page">
      <h1 className="visually-hidden">Map of courts</h1>
      <SearchArea />
      <div className="map-box">
        <SafeMap courts={placeCourts} {...view.map} selectedId={pick} onSelect={setPick} faded={faded} />
      </div>
      {picked ? (
        <div className="card">
          <span className="card-title">{picked.name}</span>
          <span className="card-sub">
            {picked.area}, {data.placeOf(picked).name} · {picked.typeLabel}
          </span>
          <span className="card-when">{upcoming ? `${upcoming} upcoming ${upcoming === 1 ? 'game' : 'games'}` : 'No games scheduled yet'}</span>
          <Link className="btn btn-primary" to={`/courts/${picked.id}`}>
            View court
          </Link>
        </div>
      ) : (
        <p className="muted">
          {placeCourts.length
            ? 'Tap a pin to see a court. Courts outside your chosen areas are faded. No live location is needed: the map opens on the place you choose.'
            : `No courts listed in ${view.name} yet.`}
        </p>
      )}
      <Link className="btn btn-secondary" to={addCourtLink(search.place)}>
        Add a court
      </Link>
    </div>
  )
}
