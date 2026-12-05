import { useParams } from 'react-router-dom'
import { useData } from '../lib/data.jsx'
import DataGate from '../components/DataGate.jsx'
import { sortGames } from '../lib/filters.js'
import { GameCard } from '../components/Cards.jsx'
import BackButton from '../components/BackButton.jsx'
import NotFound from './NotFound.jsx'
import { useTitle } from '../lib/useTitle.js'

const SOURCE_NOTES = {
  OpenStreetMap: 'Location from OpenStreetMap contributors. Cost, hours and surface are not confirmed yet, so check before you go.',
  'Public listing': 'Location from public listings. Cost, hours and surface are not confirmed yet, so check before you go.',
  Sample: 'Sample court with made up details.',
}

export default function CourtPage() {
  return (
    <DataGate>
      <CourtReady />
    </DataGate>
  )
}

function CourtReady() {
  const { id } = useParams()
  const { cityById, courtById, upcomingGamesAt } = useData()
  const court = courtById(id)
  useTitle(court ? court.name : 'Court not found')
  if (!court) return <NotFound what="court" />

  const city = cityById(court.city)
  const manager = court.managerName
  const games = sortGames(upcomingGamesAt(court.id))

  const facts = [
    ['Type', court.typeLabel],
    ['Cost', court.cost],
    ['Court size', court.size],
    ['Surface', court.surface],
    ['Hours', court.hours],
    ['Area', court.area],
  ]

  return (
    <div className="page">
      <BackButton />
      <div className="court-photo" role="img" aria-label={`Photo placeholder for ${court.name}`}>
        <svg width="100%" height="100%" viewBox="0 0 342 150" preserveAspectRatio="none" aria-hidden="true">
          <rect x="16" y="16" width="310" height="118" rx="4" fill="none" stroke="#FF6B00" strokeWidth="2.5" />
          <path d="M171 16 V134 M16 45 H66 V105 H16 M326 45 H276 V105 H326" fill="none" stroke="#FF6B00" strokeWidth="2.5" />
          <circle cx="171" cy="75" r="22" fill="none" stroke="#FF6B00" strokeWidth="2.5" />
        </svg>
        <span>No photo yet</span>
      </div>

      <div>
        <h1 className="page-title" style={{ fontSize: 26 }}>
          {court.name}
        </h1>
        <p className="muted">
          {court.area}, {city?.name}
        </p>
        {court.locationNote && <p style={{ margin: '6px 0 0' }}>{court.locationNote}</p>}
        {!city?.isSample && (
          <a
            className="btn-text"
            style={{ padding: 0, marginTop: 6, display: 'inline-block' }}
            href={`https://www.google.com/maps/search/?api=1&query=${court.coords[1]},${court.coords[0]}`}
            target="_blank"
            rel="noreferrer"
          >
            Get directions
          </a>
        )}
      </div>

      <dl className="facts">
        {facts.map(([k, v]) => (
          <div className="fact" key={k}>
            <dt className="label">{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>

      {court.facilities.length > 0 && (
        <div className="filter-group">
          <span className="label">Facilities</span>
          <div className="chip-row">
            {court.facilities.map((f) => (
              <span key={f} className="pill" style={{ background: 'var(--sf)', border: '1px solid var(--ln2)', padding: '5px 12px', fontSize: 13 }}>
                {f}
              </span>
            ))}
          </div>
        </div>
      )}
      <p className="muted" style={{ fontSize: 13 }}>
        {SOURCE_NOTES[court.source] || SOURCE_NOTES['Public listing']}
      </p>

      {manager ? (
        <p className="note-warm">This court has a manager, {manager}.</p>
      ) : (
        <p className="note-dashed">No court manager is on CourtLink yet, so the details above are all CourtLink knows.</p>
      )}

      <h2 style={{ margin: '6px 0 0', fontSize: 18 }}>Upcoming games here</h2>
      {games.map((g) => (
        <GameCard key={g.id} game={g} showCourt={false} />
      ))}
      {games.length === 0 && <p className="muted">No games scheduled here yet.</p>}
    </div>
  )
}
