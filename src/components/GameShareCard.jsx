import { Link } from 'react-router-dom'
import { useData } from '../lib/data.jsx'
import { dayLabel, timeLabel } from '../lib/dates.js'

const LIVE_HOURS = 3

// Where a game stands right now. "now" comes from the chat, which ticks every minute.
export function gameStatus(game, now = Date.now()) {
  const start = new Date(game.starts_at).getTime()
  const open = game.spots_total - game.spots_filled
  if (game.status === 'cancelled') return { text: 'Cancelled', tone: 'closed' }
  if (now >= start + LIVE_HOURS * 60 * 60 * 1000) return { text: 'Finished', tone: 'closed' }
  if (now >= start) return { text: 'Started', tone: 'ink' }
  if (open <= 0) return { text: 'Full', tone: 'closed' }
  return { text: `${open} of ${game.spots_total} open`, tone: 'warm' }
}

const YOU = {
  organizer: "You're organizing this game",
  accepted: "You're in",
  pending: 'Your request is waiting',
}

// A game shown inside a chat message. It stays up to date: spots, cancellations and whether
// you're in. Tapping it opens the game.
export default function GameShareCard({ game, you, now }) {
  const { courtById, placeOf } = useData()
  if (!game) {
    return <span className="game-share gone">This game is no longer listed.</span>
  }
  const court = courtById(game.court_id)
  const zone = court ? placeOf(court).timezone : 'UTC'
  const start = new Date(game.starts_at)
  const status = gameStatus(game, now)
  const age = game.age_rule === '13plus' ? 'Open to 13 and over' : 'Adults only'
  return (
    <Link className="game-share" to={`/games/${game.id}`} onClick={(e) => e.stopPropagation()}>
      <span className="game-share-top">
        <strong>
          {game.format} · {game.skill}
        </strong>
        <span className={`pill pill-${status.tone}`}>{status.text}</span>
      </span>
      <span className="game-share-when">
        {dayLabel(start, zone)}, {timeLabel(start, zone)}
      </span>
      {court && (
        <span className="game-share-where">
          {court.name}, {court.area}
        </span>
      )}
      <span className="game-share-meta">
        {game.cost_label} · {age}
      </span>
      {you && YOU[you] && <span className="game-share-you">{YOU[you]}</span>}
    </Link>
  )
}
