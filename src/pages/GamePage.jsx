import { useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { useData } from '../lib/data.jsx'
import { useAuth } from '../lib/auth.jsx'
import BackButton from '../components/BackButton.jsx'
import DataGate from '../components/DataGate.jsx'
import NotFound from './NotFound.jsx'
import { useTitle } from '../lib/useTitle.js'

export default function GamePage() {
  return (
    <DataGate>
      <GameReady />
    </DataGate>
  )
}

function initials(name) {
  return name
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()
}

function GameReady() {
  const { id } = useParams()
  const location = useLocation()
  const { gameById, courtById, cityById, isUpcoming } = useData()
  const auth = useAuth()
  const [note, setNote] = useState(false)
  const game = gameById(id)
  const court = game ? courtById(game.court) : null
  useTitle(game && court ? `${game.format} at ${court.name}` : 'Game not found')
  if (!game || !court) return <NotFound what="game" />

  const city = cityById(court.city)
  const full = game.open <= 0
  const started = !isUpcoming(game)
  const organizerName = game.organizer?.name || game.hostName || 'Organizer'
  const next = encodeURIComponent(location.pathname)

  const facts = [
    ['Format', game.format],
    ['Skill level', game.skill],
    ['Cost', game.cost],
    ['Spots', full ? 'Full' : `${game.open} of ${game.total} open`],
    ['Ages', game.age],
    ['Court type', court.type],
  ]

  let action
  if (started) action = <p className="muted">This game has already started.</p>
  else if (!auth.user)
    action = (
      <>
        <Link className="btn btn-primary" to={`/login?next=${next}`}>
          Log in to request a spot
        </Link>
        <p className="muted" style={{ fontSize: 13 }}>
          New here? <Link to={`/signup?next=${next}`}>Create a free account</Link>
        </p>
      </>
    )
  else if (auth.isLocked)
    action = <p className="note-warm">Your account is waiting for a parent or guardian to approve it. Until then you can browse games, but not join them.</p>
  else if (full) action = <p className="muted">This game is full.</p>
  else
    action = (
      <>
        <button type="button" className="btn btn-primary" onClick={() => setNote(true)}>
          Request to join
        </button>
        <button type="button" className="btn btn-secondary" onClick={() => setNote(true)}>
          Ask the organizer a question
        </button>
        {note && (
          <p className="note-warm" role="status">
            Requests and private chats are the next step we're building. Your account is ready for them.
          </p>
        )}
      </>
    )

  return (
    <div className="page">
      <BackButton />
      <div className="hero">
        <span className="hero-kicker">
          {game.day}, {game.time}
        </span>
        <span className="hero-title">
          {game.format} · {game.skill}
        </span>
        <span className="hero-sub">
          {court.name}, {court.area}, {city?.name}
        </span>
      </div>

      <dl className="facts">
        {facts.map(([k, v]) => (
          <div className="fact" key={k}>
            <dt className="label">{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>

      <div className="card" style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <span className="avatar">{initials(organizerName)}</span>
        <span style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <span className="label">Organizer</span>
          {game.organizer ? <Link to={`/players/${game.organizer.id}`}>{organizerName}</Link> : <strong>{organizerName}</strong>}
        </span>
      </div>

      <Link to={`/courts/${court.id}`} className="btn-text" style={{ alignSelf: 'flex-start', padding: 0 }}>
        View court details
      </Link>

      {action}
    </div>
  )
}
