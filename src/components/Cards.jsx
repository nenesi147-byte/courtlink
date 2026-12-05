import { Link } from 'react-router-dom'
import { useData } from '../lib/data.jsx'

export function GameCard({ game, showCourt = true }) {
  const { courtById } = useData()
  const court = courtById(game.court)
  const full = game.open <= 0
  const teenOk = game.age === 'Open to 13 and over'
  return (
    <Link className="card" to={`/games/${game.id}`}>
      <span className="card-top">
        <span className="card-when">
          {game.day}, {game.time}
        </span>
        <span className={full ? 'pill pill-closed' : 'pill pill-warm'}>{full ? 'Full' : `${game.open} of ${game.total} open`}</span>
      </span>
      <span className="card-title">
        {game.format} · {game.skill}
      </span>
      {showCourt && court && (
        <span className="card-sub">
          {court.name}, {court.area}
        </span>
      )}
      <span className="chip-row">
        <span className="pill">{game.cost}</span>
        {court && <span className="pill">{court.typeLabel}</span>}
        <span className={teenOk ? 'pill pill-ink' : 'pill'}>{game.age}</span>
      </span>
    </Link>
  )
}

export function CourtCard({ court, upcoming }) {
  const { placeOf } = useData()
  return (
    <Link className="card" to={`/courts/${court.id}`}>
      <span className="card-top">
        <span className="card-title">{court.name}</span>
        <span className="pill pill-ink">{court.typeLabel}</span>
      </span>
      <span className="card-sub">
        {court.area}, {placeOf(court).name}
        {court.isFree === null ? '' : ` · ${court.cost}`}
      </span>
      {court.facilities.length > 0 && <span className="card-meta">{court.facilities.join(', ')}</span>}
      <span className="card-when">{upcoming ? `${upcoming} upcoming ${upcoming === 1 ? 'game' : 'games'}` : 'No games scheduled yet'}</span>
    </Link>
  )
}
