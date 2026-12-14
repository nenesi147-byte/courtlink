import { Link } from 'react-router-dom'
import { useData } from '../lib/data.jsx'
import { RatingLine } from './Stars.jsx'
import { LockIcon } from './Icons.jsx'

// preview: shows the card as it will look, without linking anywhere (used while creating a game).
export function GameCard({ game, showCourt = true, preview = false }) {
  const { courtById } = useData()
  const court = courtById(game.court)
  const full = game.open <= 0
  const teenOk = game.age === 'Open to 13 and over'
  const Wrap = preview ? 'div' : Link
  const wrap = preview ? { className: 'card game-preview' } : { className: 'card', to: `/games/${game.id}` }
  return (
    <Wrap {...wrap}>
      <span className="card-top">
        <span className="card-when">
          {game.day}, {game.time}
        </span>
        {game.waiting ? (
          <span className="pill pill-closed">Waiting for approval</span>
        ) : (
          <span className={full ? 'pill pill-closed' : 'pill pill-warm'}>{full ? 'Full' : `${game.open} of ${game.total} open`}</span>
        )}
      </span>
      <span className="card-title">
        {game.format} · {game.skill}
      </span>
      {showCourt && court && (
        <span className="card-sub">
          {court.name}, {court.area}
        </span>
      )}
      {showCourt && !court && preview && <span className="card-sub muted">No court picked yet</span>}
      <span className="chip-row">
        <span className="pill">{game.cost}</span>
        {court && <span className="pill">{court.typeLabel}</span>}
        <span className={teenOk ? 'pill pill-ink' : 'pill'}>{game.age}</span>
        {game.private && (
          <span className="pill pill-private">
            <LockIcon width="12" height="12" />
            Private
          </span>
        )}
      </span>
    </Wrap>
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
      <RatingLine rating={court.rating} />
      {court.facilities.length > 0 && <span className="card-meta">{court.facilities.join(', ')}</span>}
      <span className="card-when">{upcoming ? `${upcoming} upcoming ${upcoming === 1 ? 'game' : 'games'}` : 'No games scheduled yet'}</span>
    </Link>
  )
}
