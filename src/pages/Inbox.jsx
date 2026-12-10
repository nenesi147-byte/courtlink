import { Link, Outlet, useMatch } from 'react-router-dom'
import { useAuth } from '../lib/auth.jsx'
import { useData } from '../lib/data.jsx'
import { useInbox } from '../lib/inbox.jsx'
import { useKeys } from '../lib/keys.jsx'
import { KeysGate, RecoveryBanner } from '../components/ChatKeys.jsx'
import { SlideChoice } from '../components/Controls.jsx'
import { dayLabel, timeLabel } from '../lib/dates.js'
import Avatar from '../components/Avatar.jsx'
import { useTitle } from '../lib/useTitle.js'
import { useCleanText } from '../lib/useCleanText.js'

export const MY_ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'

// "3:40 PM" for today, otherwise "Yesterday"-style day labels.
export function whenLabel(date) {
  const day = dayLabel(date, MY_ZONE)
  return day === 'Today' ? timeLabel(date, MY_ZONE) : day
}

// One line describing a game, in the court's own time zone.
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

function ChatRow({ chat, current }) {
  const clean = useCleanText()
  return (
    <li>
      <Link to={`/inbox/${chat.id}`} className={`chat-row${chat.unread ? ' unread' : ''}${current ? ' current' : ''}`} aria-current={current ? 'page' : undefined}>
        <Avatar id={chat.otherId} name={chat.otherName} photo={chat.otherPhoto} teen={chat.teen} />
        <span className="chat-row-text">
          <span className="chat-row-top">
            <strong>{chat.otherName}</strong>
            <span className="chat-time">{whenLabel(chat.lastAt)}</span>
          </span>
          {chat.otherCourtName && <span className="chat-court">{chat.otherCourtName}</span>}
          <span className="chat-preview">
            {chat.waiting ? 'Request sent: ' : chat.lastFromMe ? 'You: ' : ''}
            {clean(chat.preview)}
          </span>
        </span>
        {chat.unread && (
          <span className="unread-dot">
            <span className="visually-hidden">New message</span>
          </span>
        )}
      </Link>
    </li>
  )
}

// The Inbox: your chats on one side, the open chat on the other. On a phone you see one at a time.
export default function Inbox() {
  const auth = useAuth()
  const inbox = useInbox()
  const keys = useKeys()
  const open = useMatch('/inbox/:id')
  const openId = open?.params.id
  // An open chat sets its own title.
  const waitingTeen = auth.isTeen && auth.profile?.account_status !== 'active'
  useTitle(open && auth.user && !waitingTeen ? undefined : 'Inbox')

  if (!auth.ready) return null
  if (!auth.user) {
    return (
      <div className="page page-narrow">
        <h1 className="page-title">Inbox</h1>
        <div className="card" style={{ gap: 10 }}>
          <p className="muted">Log in to message other players.</p>
          <Link className="btn btn-primary" to={`/login?next=${encodeURIComponent(open ? `/inbox/${openId}` : '/inbox')}`}>
            Log in
          </Link>
        </div>
      </div>
    )
  }
  if (waitingTeen) {
    return (
      <div className="page page-narrow">
        <h1 className="page-title">Inbox</h1>
        <p className="note-warm">You can message other players under 18 once your parent or guardian approves your account.</p>
      </div>
    )
  }

  // Chats are end to end encrypted: until this device has the chat key, it shows how to get it.
  if (!keys.ready) {
    return (
      <div className="page page-narrow">
        <h1 className="page-title">Inbox</h1>
        <KeysGate />
      </div>
    )
  }

  const showingRequests = inbox.view === 'requests' && inbox.requests.length > 0
  const list = showingRequests ? inbox.requests : inbox.chats
  const newRequests = inbox.requests.filter((c) => c.unread).length

  return (
    <div className={`inbox-shell${open ? ' has-open' : ''}`}>
      <section className="inbox-side" aria-label="Your chats">
        <div className="inbox-top">
          <h1 className="page-title">Inbox</h1>
          <Link className="btn btn-secondary btn-small" to="/inbox/new">
            New message
          </Link>
        </div>
        <RecoveryBanner />
        {auth.isTeen && (
          <p className="field-help" style={{ margin: 0 }}>
            You can chat with other players under 18. Teen chats aren't private from CourtLink: its reviewers can read a chat when someone reports it.
          </p>
        )}

        {inbox.requests.length > 0 && (
          <SlideChoice
            look="segmented"
            label="Show"
            options={[
              { value: 'chats', label: 'Chats' },
              {
                value: 'requests',
                label: (
                  <>
                    Requests ({inbox.requests.length})
                    {newRequests > 0 && <span className="visually-hidden">, {newRequests} new</span>}
                  </>
                ),
              },
            ]}
            value={showingRequests ? 'requests' : 'chats'}
            onPick={inbox.setView}
          />
        )}
        {showingRequests && (
          <p className="muted inbox-hint">People you haven't chatted with yet. They can't send more until you accept, and they aren't told if you delete.</p>
        )}

        {inbox.status === 'loading' && <div className="skeleton" />}
        {inbox.status === 'error' && (
          <div className="card" role="alert">
            <p>We couldn't load your chats.</p>
            <button type="button" className="btn btn-secondary" onClick={inbox.reload}>
              Try again
            </button>
          </div>
        )}
        {inbox.status === 'ready' && list.length === 0 && (
          <div className="card" style={{ gap: 10 }}>
            <p>No chats yet.</p>
            <p className="muted">
              {auth.isTeen
                ? 'Message another player under 18 by their username.'
                : 'Message a player by their username, or open a game and ask the organizer. Players who ask about your games show up here too.'}
            </p>
            <Link className="btn btn-secondary" to="/">
              Find a game
            </Link>
          </div>
        )}
        <ul className="chat-list">
          {list.map((chat) => (
            <ChatRow key={chat.id} chat={chat} current={chat.id === openId} />
          ))}
        </ul>
      </section>
      <section className="inbox-main">
        <Outlet />
      </section>
    </div>
  )
}

// What the right side shows on a computer when no chat is open.
export function InboxIntro() {
  return (
    <div className="inbox-intro">
      <p>Pick a chat, or message a player by their username.</p>
      <Link className="btn btn-primary" to="/inbox/new">
        New message
      </Link>
    </div>
  )
}
