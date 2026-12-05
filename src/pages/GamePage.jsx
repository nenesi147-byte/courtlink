import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { cityById, courtById, gameById, isUpcoming, personById } from '../data/sample.js'
import BackButton from '../components/BackButton.jsx'
import NotFound from './NotFound.jsx'
import { useTitle } from '../lib/useTitle.js'

export default function GamePage() {
  const { id } = useParams()
  const [note, setNote] = useState(false)
  const game = gameById(id)
  const court = game ? courtById(game.court) : null
  useTitle(game && court ? `${game.format} at ${court.name}` : 'Game not found')
  if (!game || !court) return <NotFound what="game" />

  const city = cityById(court.city)
  const organizer = personById(game.organizer)
  const full = game.open <= 0
  const started = !isUpcoming(game)

  const facts = [
    ['Format', game.format],
    ['Skill level', game.skill],
    ['Cost', game.cost],
    ['Spots', full ? 'Full' : `${game.open} of ${game.total} open`],
    ['Ages', game.age],
    ['Court type', court.type],
  ]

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
          {court.name}, {court.area}, {city.name}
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
        <span className="avatar">{organizer.initials}</span>
        <span style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <span className="label">Organizer</span>
          <strong>{organizer.name}</strong>
        </span>
      </div>

      <Link to={`/courts/${court.id}`} className="btn-text" style={{ alignSelf: 'flex-start', padding: 0 }}>
        View court details
      </Link>

      {started ? (
        <p className="muted">This game has already started.</p>
      ) : full ? (
        <p className="muted">This game is full.</p>
      ) : (
        <button type="button" className="btn btn-primary" onClick={() => setNote(true)}>
          Request to join
        </button>
      )}
      <button type="button" className="btn btn-secondary" onClick={() => setNote(true)}>
        Ask the organizer a question
      </button>
      {note && (
        <p className="note-warm" role="status">
          Accounts come in milestone 3. Joining games and private chats come right after that.
        </p>
      )}
    </div>
  )
}
