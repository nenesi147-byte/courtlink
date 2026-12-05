import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase.js'
import { useAuth } from '../lib/auth.jsx'
import { useData } from '../lib/data.jsx'
import { CHAT_FIELDS, friendlyDbError, toChat, useInbox } from '../lib/inbox.jsx'
import { MY_ZONE, useGameLine, whenLabel } from './Inbox.jsx'
import { timeLabel } from '../lib/dates.js'
import BlockButton from '../components/BlockButton.jsx'
import { useBlocks } from '../lib/blocks.jsx'
import { useTitle } from '../lib/useTitle.js'
import ReportButton from '../components/ReportButton.jsx'
import PlayerName from '../components/PlayerName.jsx'
import { BackIcon } from '../components/Icons.jsx'
import { initialsOf } from '../components/ProfileCard.jsx'

const MAX_LENGTH = 1000
// New messages arrive live. This check is only a backup: often while the live connection is
// down, rarely while it's up.
const CHECK_MS = 4000
const CHECK_WHILE_LIVE_MS = 30000
const GAME_FIELDS = 'id, starts_at, format, skill, status, court_id, organizer_id'

// What the little grey lines in a chat say, from your point of view.
function eventText(kind, mine, name, game) {
  const it = game ? 'this game' : 'a game'
  switch (kind) {
    case 'game':
      return mine ? `You asked about ${it}` : `${name} asked about ${it}`
    case 'request':
      return mine ? `You asked to join ${it}` : `${name} asked to join ${it}`
    case 'accepted':
      return mine ? `You accepted ${name}'s request` : `${name} accepted your request. You're in.`
    case 'declined':
      return mine ? `You declined ${name}'s request` : `${name} declined your request`
    case 'withdrawn':
      return mine ? `You withdrew from ${it}` : `${name} withdrew from ${it}`
    case 'game_cancelled':
      return mine ? `You cancelled ${it}` : `${name} cancelled ${it}`
    case 'removed':
      return 'A message was removed by CourtLink'
    default:
      return ''
  }
}

// "3:40 PM" today, "Thu 3 Dec, 3:40 PM" on other days.
function stamp(at) {
  const day = whenLabel(at)
  const time = timeLabel(at, MY_ZONE)
  return day === time ? time : `${day}, ${time}`
}

// A fresh chat screen for each chat, so nothing carries over when you switch.
export default function ChatRoute() {
  const { id } = useParams()
  return <Chat key={id} id={id} />
}

function Chat({ id }) {
  const navigate = useNavigate()
  const auth = useAuth()
  const inbox = useInbox()
  const data = useData()
  const gameLine = useGameLine()
  const blocks = useBlocks()
  const me = auth.user?.id
  const markRead = inbox?.markRead

  // The chat comes from the Inbox list when it's there, so changes (like an accepted request)
  // show up straight away. Older chats outside the list are loaded on their own.
  const listed = inbox?.chatById(id)
  const [fetched, setFetched] = useState({ status: 'loading', chat: null })
  const [accepted, setAccepted] = useState(false)
  const base = listed || fetched.chat
  const chat = base && accepted ? { ...base, isRequest: false, waiting: false } : base
  const chatStatus = listed ? 'ready' : fetched.status

  const [messages, setMessages] = useState([])
  const [messagesStatus, setMessagesStatus] = useState('loading')
  const [games, setGames] = useState({})
  const [joinRequests, setJoinRequests] = useState([])
  const [draft, setDraft] = useState('')
  const [sendError, setSendError] = useState('')
  const [sending, setSending] = useState(false)
  const [busy, setBusy] = useState(false)
  const [actionError, setActionError] = useState('')
  const lastId = useRef(0)
  const asked = useRef(new Set())
  const lastCheck = useRef(Date.now())
  const listRef = useRef(null)
  // True while you're at the bottom of the chat, so new messages keep it there.
  const atBottom = useRef(true)
  const otherId = chat?.otherId
  useTitle(chat ? `Chat with ${chat.otherName}` : 'Chat')

  useEffect(() => {
    if (!me || listed) return
    let stop = false
    supabase
      .from('conversations')
      .select(CHAT_FIELDS)
      .eq('id', id)
      .maybeSingle()
      .then(({ data: row, error }) => {
        if (stop) return
        setFetched(error ? { status: 'error', chat: null } : row ? { status: 'ready', chat: toChat(row, me) } : { status: 'missing', chat: null })
      })
    return () => {
      stop = true
    }
  }, [id, me, listed])

  // Games mentioned in the chat, looked up once each.
  const needGames = useCallback(async (ids) => {
    const missing = [...new Set(ids.filter((g) => g && !asked.current.has(g)))]
    if (!missing.length) return
    missing.forEach((g) => asked.current.add(g))
    const { data: rows } = await supabase.from('games').select(GAME_FIELDS).in('id', missing)
    if (rows?.length) setGames((prev) => ({ ...prev, ...Object.fromEntries(rows.map((g) => [g.id, g])) }))
  }, [])

  // Join requests waiting between the two of you, on either person's games.
  const loadJoinRequests = useCallback(async () => {
    if (!me || !otherId) return
    const { data: rows } = await supabase.from('join_requests').select('id, status, game_id, player_id').in('player_id', [me, otherId]).eq('status', 'pending')
    setJoinRequests(rows || [])
    needGames((rows || []).map((r) => r.game_id))
  }, [me, otherId, needGames])

  useEffect(() => {
    loadJoinRequests()
  }, [loadJoinRequests])

  // Adds messages to the screen, skipping any already there.
  const addMessages = useCallback(
    (rows, { first = false } = {}) => {
      if (!rows.length) return
      lastId.current = Math.max(lastId.current, ...rows.map((r) => r.id))
      setMessages((prev) => {
        const seen = new Set(prev.map((m) => m.id))
        const fresh = rows.filter((r) => !seen.has(r.id))
        return fresh.length ? prev.concat(fresh).sort((a, b) => a.id - b.id) : prev
      })
      needGames(rows.map((r) => r.game_id))
      if (first) return
      if (rows.some((r) => r.sender_id !== me)) markRead?.(id)
      // Someone asked to join, answered or cancelled: refresh the requests and the games.
      if (rows.some((r) => r.kind !== 'text')) {
        loadJoinRequests()
        data.reload()
      }
    },
    [id, me, markRead, needGames, loadJoinRequests, data],
  )

  const loadNew = useCallback(async () => {
    lastCheck.current = Date.now()
    const query = supabase.from('messages').select('id, sender_id, kind, body, created_at, game_id, conversation_id').eq('conversation_id', id).order('id').limit(500)
    const { data: rows, error } = await (lastId.current ? query.gt('id', lastId.current) : query)
    if (error) {
      setMessagesStatus((s) => (s === 'loading' ? 'error' : s))
      return
    }
    const first = lastId.current === 0
    setMessagesStatus('ready')
    addMessages(rows, { first })
  }, [id, addMessages])

  // Timers and the live connection always call the newest versions of these.
  const loadNewRef = useRef(loadNew)
  loadNewRef.current = loadNew
  const addRef = useRef(addMessages)
  addRef.current = addMessages
  const liveRef = useRef(false)
  liveRef.current = Boolean(inbox?.live)

  useEffect(() => {
    if (!me) return
    loadNewRef.current()
    markRead?.(id)
    const stop = inbox?.onMessage((row) => {
      if (row.conversation_id === id) addRef.current([row])
    })
    const timer = setInterval(() => {
      if (document.visibilityState !== 'visible') return
      const wait = liveRef.current ? CHECK_WHILE_LIVE_MS : CHECK_MS
      if (Date.now() - lastCheck.current >= wait - 100) loadNewRef.current()
    }, CHECK_MS)
    return () => {
      stop?.()
      clearInterval(timer)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, me])

  // After the live connection comes back, fetch anything sent while it was down.
  const liveSince = inbox?.liveSince
  useEffect(() => {
    if (liveSince > 1) loadNewRef.current()
  }, [liveSince])

  // Keep the newest message in view, including when game details load in after the messages.
  // If you've scrolled up to read, it stays where you are.
  useLayoutEffect(() => {
    const box = listRef.current
    if (box && atBottom.current) box.scrollTop = box.scrollHeight
  }, [messages, games])

  async function send(e) {
    e?.preventDefault()
    const body = draft.trim()
    if (!body || sending) return
    setSending(true)
    setSendError('')
    const { data: newId, error } = await supabase.rpc('send_message', { p_conversation_id: id, p_body: body })
    setSending(false)
    if (error) {
      setSendError(friendlyDbError(error, "Your message didn't send. Try again."))
      return
    }
    setDraft('')
    if (typeof newId === 'number') {
      addMessages([{ id: newId, conversation_id: id, sender_id: me, kind: 'text', body, created_at: new Date().toISOString(), game_id: null }])
    }
    loadNew()
    inbox?.reload()
  }

  async function act(action, fallback) {
    setBusy(true)
    setActionError('')
    const { error } = await action()
    setBusy(false)
    if (error) setActionError(friendlyDbError(error, fallback))
    return !error
  }

  async function answerJoin(requestId, accept) {
    const ok = await act(() => supabase.rpc('respond_to_request', { p_request_id: requestId, p_accept: accept }), "That didn't go through. Try again.")
    if (!ok) return
    await Promise.all([loadNew(), loadJoinRequests(), data.reload()])
    inbox?.reload()
  }

  async function answerMessageRequest(accept) {
    const ok = await act(() => supabase.rpc('answer_chat_request', { p_conversation_id: id, p_accept: accept }), "That didn't go through. Try again.")
    if (!ok) return
    inbox?.setView('chats')
    await inbox?.reload()
    if (accept) setAccepted(true)
    else navigate('/inbox', { replace: true })
  }

  if (!auth.ready) return null
  if (chatStatus === 'loading') return <div className="chat-page"><div className="skeleton" /></div>
  if (chatStatus !== 'ready' || !chat) {
    return (
      <div className="chat-page">
        <p>{chatStatus === 'error' ? "We couldn't load this chat. Check your connection and try again." : "This chat doesn't exist, or it isn't yours."}</p>
        <Link className="btn btn-secondary" to="/inbox" style={{ alignSelf: 'flex-start' }}>
          Back to Inbox
        </Link>
      </div>
    )
  }

  const iBlocked = blocks.isBlocked(chat.otherId)
  const now = new Date()
  // Pending requests on a game that's still on, where one of you organizes and the other asked.
  const waitingJoins = joinRequests.filter((r) => {
    const g = games[r.game_id]
    const organizer = r.player_id === me ? chat.otherId : me
    return g && g.organizer_id === organizer && g.status === 'open' && new Date(g.starts_at) > now
  })

  return (
    <div className="chat-page">
      <Link className="btn-text phone-only chat-back" to="/inbox">
        <BackIcon />
        Inbox
      </Link>
      <header className="chat-head">
        <span className="avatar" aria-hidden="true">
          {initialsOf(chat.otherName)}
        </span>
        <h1 className="chat-title">
          <PlayerName id={chat.otherId} name={chat.otherName} courtId={chat.otherCourtId} courtName={chat.otherCourtName} />
        </h1>
      </header>

      {waitingJoins.map((r) => {
        const game = games[r.game_id]
        const iOrganize = r.player_id !== me
        return (
          <div key={r.id} className="request-banner" role="status">
            <span>
              {iOrganize ? `${chat.otherName} wants to join ` : 'Your request to join '}
              <Link to={`/games/${game.id}`}>{gameLine(game)}</Link>
              {iOrganize ? '.' : ` is waiting for ${chat.otherName}.`}
            </span>
            {iOrganize && (
              <span className="request-actions">
                <button type="button" className="btn btn-primary btn-small" onClick={() => answerJoin(r.id, true)} disabled={busy}>
                  Accept
                </button>
                <button type="button" className="btn btn-secondary btn-small" onClick={() => answerJoin(r.id, false)} disabled={busy}>
                  Decline
                </button>
              </span>
            )}
          </div>
        )
      })}

      <ol
        className="messages"
        aria-label="Messages"
        aria-live="polite"
        ref={listRef}
        onScroll={(e) => {
          const box = e.currentTarget
          atBottom.current = box.scrollHeight - box.scrollTop - box.clientHeight < 80
        }}
      >
        <li className="chat-safety">Meet at the court. Don't share your home address, and never send money before the game.</li>
        {messagesStatus === 'loading' && <li className="muted">Loading messages…</li>}
        {messagesStatus === 'error' && <li className="form-error">We couldn't load messages. They'll appear when the connection is back.</li>}
        {messages.map((m, i) => {
          const mine = m.sender_id === me
          const at = new Date(m.created_at)
          if (m.kind === 'text') {
            return (
              <li key={m.id} className={mine ? 'bubble mine' : 'bubble'}>
                <span className="visually-hidden">{mine ? 'You' : chat.otherName}: </span>
                <span className="bubble-body">{m.body}</span>
                <span className="bubble-time">{stamp(at)}</span>
              </li>
            )
          }
          const game = m.game_id ? games[m.game_id] : null
          const custom = m.kind === 'game_cancelled' && m.body
          // Name the game once per run of updates about it, not on every line.
          const previous = messages.slice(0, i).findLast((x) => x.kind !== 'text')
          const showGame = m.game_id && previous?.game_id !== m.game_id
          return (
            <li key={m.id} className="chat-event">
              <span>{custom ? m.body : eventText(m.kind, mine, chat.otherName, m.game_id)}</span>
              {showGame && (
                <Link className="chat-game-link" to={`/games/${m.game_id}`}>
                  {game ? gameLine(game) : 'See the game'}
                </Link>
              )}
              {m.kind === 'request' && m.body && <span className={mine ? 'bubble mine' : 'bubble'}>{m.body}</span>}
            </li>
          )
        })}
      </ol>

      {actionError && (
        <p className="form-error" role="alert">
          {actionError}
        </p>
      )}

      {iBlocked ? (
        <div className="note-dashed blocked-note" role="status">
          <span>You blocked {chat.otherName}, so messages are off in this chat.</span>
          <BlockButton playerId={chat.otherId} name={chat.otherName} compact />
        </div>
      ) : chat.isRequest ? (
        <div className="message-request" role="region" aria-label="Message request">
          <p>
            <strong>{chat.otherName} wants to message you.</strong> They can't send more until you accept. If you delete it, they aren't told.
          </p>
          <div className="request-actions">
            <button type="button" className="btn btn-primary" onClick={() => answerMessageRequest(true)} disabled={busy}>
              Accept
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => answerMessageRequest(false)} disabled={busy}>
              Delete
            </button>
          </div>
          <div className="request-actions">
            <BlockButton playerId={chat.otherId} name={chat.otherName} compact />
            <ReportButton kind="chat" targetId={chat.id} compact />
          </div>
        </div>
      ) : chat.waiting ? (
        <p className="note-dashed" role="status">
          Message request sent. You can send more once {chat.otherName} accepts.
        </p>
      ) : (
        <form className="composer" onSubmit={send}>
          <label htmlFor="chat-draft" className="visually-hidden">
            Message {chat.otherName}
          </label>
          <textarea
            id="chat-draft"
            rows={2}
            value={draft}
            maxLength={MAX_LENGTH}
            placeholder={`Message ${chat.otherName}`}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) send(e)
            }}
          />
          <button type="submit" className="btn btn-primary" disabled={sending || !draft.trim()}>
            {sending ? 'Sending…' : 'Send'}
          </button>
        </form>
      )}
      {draft.length > MAX_LENGTH - 100 && <p className="field-help">{MAX_LENGTH - draft.length} characters left</p>}
      {sendError && (
        <p className="form-error" role="alert">
          {sendError}
        </p>
      )}
      {!chat.isRequest && (
        <details className="chat-more">
          <summary>Safety options</summary>
          {!iBlocked && <BlockButton playerId={chat.otherId} name={chat.otherName} compact />}
          <ReportButton kind="chat" targetId={chat.id} compact />
        </details>
      )}
    </div>
  )
}
