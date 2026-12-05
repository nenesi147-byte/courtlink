import { Link } from 'react-router-dom'

// A player's name with their home court, as "John Doe · Mo Arena". No court: just the name.
export default function PlayerName({ id, name, courtId, courtName, link = true }) {
  const shown = name || 'Player'
  return (
    <span className="player-name">
      {link && id ? <Link to={`/players/${id}`}>{shown}</Link> : <span>{shown}</span>}
      {courtName && (
        <>
          <span className="player-court-dot" aria-hidden="true">
            {' · '}
          </span>
          <span className="visually-hidden">, </span>
          {courtId ? (
            <Link className="player-court" to={`/courts/${courtId}`}>
              <span className="visually-hidden">plays at </span>
              {courtName}
            </Link>
          ) : (
            <span className="player-court">{courtName}</span>
          )}
        </>
      )}
    </span>
  )
}
