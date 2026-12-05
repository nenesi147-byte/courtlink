import { Link } from 'react-router-dom'
import { useAuth } from '../lib/auth.jsx'
import { useData } from '../lib/data.jsx'
import { useInbox } from '../lib/inbox.jsx'
import { dayLabel, timeLabel } from '../lib/dates.js'
import { initialsOf } from '../components/ProfileCard.jsx'
import { useTitle } from '../lib/useTitle.js'

export const MY_ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'

// "3:40 PM" for today, otherwise "Yesterday"-style day labels.
export function whenLabel(date) {
  const day = dayLabel(date, MY_ZONE)
  return day === 'Today' ? timeLabel(date, MY_ZONE) : day
}

// One line describing the game a chat is about, in the court's own time zone.
export function useGameLine() {
  const { courtById, placeOf } = useData()
  return (game) => {
    if (!game) return 'Game no longer listed'
    const court = courtById(game.court_id)
    const zone = court ? placeOf(court).timezone : 'UTC'
    const start = new Date(game.starts_at)
    const bits = [`${game.format}`, `${dayLabel(start, zone)} ${timeLabel(start, zone)}`]
    if (court) bits.push(court.name)
    return (game.status === 'cancelled' ? 'Cancelled: ' : '') + bits.join(' · ')
  }
}

export default function Inbox() {
  useTitle('Inbox')
  const auth = useAuth()
  const inbox = useInbox()
  const gameLine = useGameLine()

  if (!auth.ready) return null
  if (!auth.user) {
    return (
      <div className="page page-narrow">
        <h1 className="page-title">Inbox</h1>
        <div className="card" style={{ gap: 10 }}>
          <p className="muted">Log in to see your chats with organizers and players.</p>
          <Link className="btn btn-primary" to="/login?next=%2Finbox">
            Log in
          </Link>
        </div>
      </div>
    )
  }
  if (auth.isTeen) {
    return (
      <div className="page page-narrow">
        <h1 className="page-title">Inbox</h1>
        <p className="note-warm">Private chats are turned off for teen accounts. You can still ask to join games that are open to 13 and over, and see your answers on your profile.</p>
      </div>
    )
  }

  return (
    <div className="page page-narrow">
      <h1 className="page-title">Inbox</h1>
      <p className="muted" style={{ marginTop: -6 }}>
        Each chat is about one game, between its organizer and one player.
      </p>
      {inbox.status === 'loading' && <div className="skeleton" />}
      {inbox.status === 'error' && (
        <div className="card" role="alert">
          <p>We couldn't load your chats.</p>
          <button type="button" className="btn btn-secondary" onClick={inbox.reload}>
            Try again
          </button>
        </div>
      )}
      {inbox.status === 'ready' && inbox.chats.length === 0 && (
        <div className="card" style={{ gap: 10 }}>
          <p>No chats yet.</p>
          <p className="muted">Open any game and tap Request to join or Ask the organizer. Players who ask about your games show up here too.</p>
          <Link className="btn btn-secondary" to="/">
            Find a game
          </Link>
        </div>
      )}
      <ul className="chat-list" aria-label="Your chats">
        {inbox.chats.map((chat) => (
          <li key={chat.id}>
            <Link to={`/inbox/${chat.id}`} className={chat.unread ? 'chat-row unread' : 'chat-row'}>
              <span className="avatar" aria-hidden="true">
                {initialsOf(chat.otherName)}
              </span>
              <span className="chat-row-text">
                <span className="chat-row-top">
                  <strong>
                    {chat.otherName}
                    {chat.otherCourtName && <span className="chat-court"> · {chat.otherCourtName}</span>}
                  </strong>
                  <span className="chat-role">{chat.iOrganize ? 'Player' : 'Organizer'}</span>
                  <span className="chat-time">{whenLabel(chat.lastAt)}</span>
                </span>
                <span className="chat-game">{gameLine(chat.game)}</span>
                <span className="chat-preview">
                  {chat.lastFromMe ? 'You: ' : ''}
                  {chat.preview}
                </span>
              </span>
              {chat.unread && (
                <span className="unread-dot">
                  <span className="visually-hidden">New message</span>
                </span>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}
