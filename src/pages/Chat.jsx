import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase.js'
import { useAuth } from '../lib/auth.jsx'
import { useData } from '../lib/data.jsx'
import { CHAT_FIELDS, friendlyDbError, toChat, useInbox } from '../lib/inbox.jsx'
import { MY_ZONE, useGameLine, whenLabel } from './Inbox.jsx'
import { timeLabel } from '../lib/dates.js'
import BackButton from '../components/BackButton.jsx'
import BlockButton from '../components/BlockButton.jsx'
import { useBlocks } from '../lib/blocks.jsx'
import { useTitle } from '../lib/useTitle.js'
import ReportButton from '../components/ReportButton.jsx'
import PlayerName from '../components/PlayerName.jsx'

const POLL_MS = 4000
const MAX_LENGTH = 1000

// What the little grey lines in a chat say, from your point of view.
function eventText(kind, mine, name) {
  switch (kind) {
    case 'request':
      return mine ? 'You asked to join this game' : `${name} asked to join this game`
    case 'accepted':
      return mine ? `You accepted ${name}'s request` : `${name} accepted your request. You're in.`
    case 'declined':
      return mine ? `You declined ${name}'s request` : `${name} declined your request`
    case 'withdrawn':
      return mine ? 'You withdrew from this game' : `${name} withdrew from this game`
    case 'game_cancelled':
      return mine ? 'You cancelled this game' : `${name} cancelled this game`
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

export default function Chat() {
  const { id } = useParams()
  const auth = useAuth()
  const inbox = useInbox()
  const data = useData()
  const gameLine = useGameLine()
  const blocks = useBlocks()
  const me = auth.user?.id

  const [chat, setChat] = useState(() => inbox?.chats.find((c) => c.id === id) || null)
  const [chatStatus, setChatStatus] = useState(chat ? 'ready' : 'loading')
  const [messages, setMessages] = useState([])
  const [messagesStatus, setMessagesStatus] = useState('loading')
  const [request, setRequest] = useState(null)
  const [draft, setDraft] = useState('')
  const [sendError, setSendError] = useState('')
  const [sending, setSending] = useState(false)
  const [answering, setAnswering] = useState(false)
  const [answerError, setAnswerError] = useState('')
  const lastId = useRef(0)
  const endRef = useRef(null)
  const markRead = inbox?.markRead
  useTitle(chat ? `Chat with ${chat.otherName}` : 'Chat')

  // The chat itself: who it's with and which game it's about.
  useEffect(() => {
    if (!me) return
    let stop = false
    supabase
      .from('conversations')
      .select(CHAT_FIELDS)
      .eq('id', id)
      .maybeSingle()
      .then(({ data: row, error }) => {
        if (stop) return
        if (error) setChatStatus('error')
        else if (!row) setChatStatus('missing')
        else {
          setChat(toChat(row, me))
          setChatStatus('ready')
        }
      })
    return () => {
      stop = true
    }
  }, [id, me])

  const loadRequest = useCallback(async () => {
    if (!chat) return
    const { data: row } = await supabase.from('join_requests').select('id, status').eq('game_id', chat.gameId).eq('player_id', chat.playerId).maybeSingle()
    setRequest(row || null)
  }, [chat])

  useEffect(() => {
    loadRequest()
  }, [loadRequest])

  // Messages: load them all once, then check for new ones every few seconds.
  const loadMessages = useCallback(async () => {
    const query = supabase.from('messages').select('id, sender_id, kind, body, created_at').eq('conversation_id', id).order('id').limit(500)
    const { data: rows, error } = await (lastId.current ? query.gt('id', lastId.current) : query)
    if (error) {
      setMessagesStatus((s) => (s === 'loading' ? 'error' : s))
      return
    }
    setMessagesStatus('ready')
    if (rows.length === 0) return
    lastId.current = rows[rows.length - 1].id
    setMessages((prev) => prev.concat(rows.filter((r) => !prev.some((p) => p.id === r.id))))
    if (rows.some((r) => r.sender_id !== me)) {
      markRead?.(id)
      if (rows.some((r) => r.kind !== 'text')) {
        loadRequest()
        data.reload()
      }
    }
  }, [id, me, markRead, loadRequest, data])

  // The timer always calls the newest version of loadMessages.
  const loadMessagesRef = useRef(loadMessages)
  loadMessagesRef.current = loadMessages

  useEffect(() => {
    if (!me) return
    lastId.current = 0
    setMessages([])
    setMessagesStatus('loading')
    loadMessagesRef.current()
    markRead?.(id)
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') loadMessagesRef.current()
    }, POLL_MS)
    return () => clearInterval(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, me])

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' })
  }, [messages.length])

  async function send(e) {
    e?.preventDefault()
    const body = draft.trim()
    if (!body || sending) return
    setSending(true)
    setSendError('')
    const { error } = await supabase.rpc('send_message', { p_conversation_id: id, p_body: body })
    setSending(false)
    if (error) {
      setSendError(friendlyDbError(error, "Your message didn't send. Try again."))
      return
    }
    setDraft('')
    await loadMessages()
    inbox?.reload()
  }

  async function answer(accept) {
    setAnswering(true)
    setAnswerError('')
    const { error } = await supabase.rpc('respond_to_request', { p_request_id: request.id, p_accept: accept })
    setAnswering(false)
    if (error) {
      setAnswerError(friendlyDbError(error, "That didn't go through. Try again."))
      return
    }
    await Promise.all([loadMessages(), loadRequest(), data.reload()])
    inbox?.reload()
  }

  if (!auth.ready) return null
  if (!auth.user) {
    return (
      <div className="page page-narrow">
        <p className="muted">Log in to see this chat.</p>
        <Link className="btn btn-primary" to={`/login?next=${encodeURIComponent(`/inbox/${id}`)}`}>
          Log in
        </Link>
      </div>
    )
  }
  if (chatStatus === 'loading') return <div className="page page-narrow"><div className="skeleton" /></div>
  if (chatStatus !== 'ready' || !chat) {
    return (
      <div className="page page-narrow">
        <BackButton />
        <p>{chatStatus === 'error' ? "We couldn't load this chat. Check your connection and try again." : "This chat doesn't exist, or it isn't yours."}</p>
        <Link className="btn btn-secondary" to="/inbox">
          Back to Inbox
        </Link>
      </div>
    )
  }

  const gameOpen = chat.game?.status === 'open' && chat.game && new Date(chat.game.starts_at) > new Date()
  const iBlocked = blocks.isBlocked(chat.otherId)

  return (
    <div className="page page-narrow chat-page">
      <BackButton />
      <header className="chat-head">
        <div>
          <h1 className="page-title" style={{ fontSize: 22, margin: 0 }}>
            <PlayerName id={chat.otherId} name={chat.otherName} courtId={chat.otherCourtId} courtName={chat.otherCourtName} />
          </h1>
          <span className="muted">{chat.iOrganize ? 'Player asking about your game' : 'Organizer'}</span>
        </div>
        {chat.game && (
          <Link className="chat-game-link" to={`/games/${chat.gameId}`}>
            {gameLine(chat.game)}
          </Link>
        )}
      </header>

      {request && (
        <div className={`request-banner status-${request.status}`} role="status">
          {chat.iOrganize ? (
            <>
              {request.status === 'pending' && <span>{chat.otherName} wants to join this game.</span>}
              {request.status === 'accepted' && <span>{chat.otherName} is in this game.</span>}
              {request.status === 'declined' && <span>You declined this request.</span>}
              {request.status === 'withdrawn' && <span>{chat.otherName} withdrew.</span>}
              {request.status === 'pending' && gameOpen && (
                <span className="request-actions">
                  <button type="button" className="btn btn-primary" onClick={() => answer(true)} disabled={answering}>
                    Accept
                  </button>
                  <button type="button" className="btn btn-secondary" onClick={() => answer(false)} disabled={answering}>
                    Decline
                  </button>
                </span>
              )}
            </>
          ) : (
            <>
              {request.status === 'pending' && <span>Your request is waiting for {chat.otherName}.</span>}
              {request.status === 'accepted' && <span>You're in this game.</span>}
              {request.status === 'declined' && <span>{chat.otherName} declined your request.</span>}
              {request.status === 'withdrawn' && <span>You withdrew from this game.</span>}
            </>
          )}
          {answerError && <span className="form-error">{answerError}</span>}
        </div>
      )}

      <p className="chat-safety">Meet at the court. Don't share your home address, and never send money before the game.</p>

      <ol className="messages" aria-label="Messages" aria-live="polite">
        {messagesStatus === 'loading' && <li className="muted">Loading messages…</li>}
        {messagesStatus === 'error' && <li className="form-error">We couldn't load messages. They'll appear when the connection is back.</li>}
        {messages.map((m) => {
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
          return (
            <li key={m.id} className="chat-event">
              <span>{m.kind === 'game_cancelled' && m.body ? m.body : eventText(m.kind, mine, chat.otherName)}</span>
              {m.body && <span className={mine ? 'bubble mine' : 'bubble'}>{m.body}</span>}
            </li>
          )
        })}
        <li ref={endRef} aria-hidden="true" className="chat-end" />
      </ol>

      {iBlocked ? (
        <div className="note-dashed blocked-note" role="status">
          <span>You blocked {chat.otherName}, so messages are off in this chat.</span>
          <BlockButton playerId={chat.otherId} name={chat.otherName} compact />
        </div>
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
      {draft.length > MAX_LENGTH - 100 && (
        <p className="field-help">
          {MAX_LENGTH - draft.length} characters left
        </p>
      )}
      {sendError && (
        <p className="form-error" role="alert">
          {sendError}
        </p>
      )}
      <details className="chat-more">
        <summary>Safety options</summary>
        {!iBlocked && <BlockButton playerId={chat.otherId} name={chat.otherName} compact />}
        <ReportButton kind="chat" targetId={chat.id} compact />
      </details>
    </div>
  )
}
