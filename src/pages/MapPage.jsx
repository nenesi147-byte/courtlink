import { useCallback, useMemo } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useData } from '../lib/data.jsx'
import DataGate from '../components/DataGate.jsx'
import { inPlace, inSearchArea } from '../lib/filters.js'
import { addCourtLink, placeView } from '../lib/placeView.js'
import { useSearch } from '../lib/search.jsx'
import SearchArea from '../components/SearchArea.jsx'
import SafeMap, { MapHint } from '../components/SafeMap.jsx'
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
  const { courts } = data
  const search = useSearch()
  const navigate = useNavigate()
  const view = placeView(data, search.place)

  const placeCourts = useMemo(() => courts.filter((c) => inPlace(c, search.place)), [courts, search.place])
  const faded = useCallback((court) => !inSearchArea(court, search.place), [search.place])
  // Tapping a pin opens that court straight away.
  const openCourt = useCallback((id) => navigate(`/courts/${id}`), [navigate])

  return (
    <div className="page">
      <h1 className="visually-hidden">Map of courts</h1>
      <SearchArea />
      <MapHint />
      <div className="map-box">
        <SafeMap courts={placeCourts} {...view.map} onSelect={openCourt} faded={faded} inPage />
      </div>
      <p className="muted">
        {placeCourts.length
          ? 'Tap a pin to open that court. Courts outside your chosen areas are faded. No live location is needed: the map opens on the place you choose.'
          : `No courts listed in ${view.name} yet.`}
      </p>
      <Link className="btn btn-secondary" to={addCourtLink(search.place)}>
        Add a court
      </Link>
    </div>
  )
}
