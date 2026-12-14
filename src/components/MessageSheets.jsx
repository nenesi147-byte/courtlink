import { useEffect, useState } from 'react'
import { Sheet } from './Controls.jsx'
import { supabase } from '../lib/supabase.js'
import { friendlyDbError, useInbox } from '../lib/inbox.jsx'
import { useBlocks } from '../lib/blocks.jsx'
import { useData } from '../lib/data.jsx'
import { useAuth } from '../lib/auth.jsx'
import { KEYS_CHANGED, useKeys } from '../lib/keys.jsx'
import Avatar from './Avatar.jsx'

const MAX_CHATS = 5
// The most messages one forward or share can send in total, across all the chats picked.
const MAX_SENT = 30

// Locks each message for its chat and sends them all at once. If someone's key changed since it
// was looked up, looks again and tries once more.
async function sendSealed(keys, entries) {
  const build = (fresh) =>
    Promise.all(
      entries.map(async ({ chat, payload, forwarded }) => {
        const sealed = await keys.seal(chat, payload, fresh)
        return { conversation_id: chat.id, body: sealed.body, enc: sealed.enc, forwarded: Boolean(forwarded) }
      }),
    )
  for (const fresh of [false, true]) {
    let items
    try {
      items = await build(fresh)
    } catch (e) {
      return { error: { message: e.message } }
    }
    const res = await supabase.rpc('send_encrypted_many', { p_items: items })
    if (!res.error || fresh || !KEYS_CHANGED.test(res.error.message || '')) return res
  }
  return { error: { message: '' } }
}

// The game a message shares, and its words, as they go into a new encrypted message.
const payloadOf = (m) => ({ t: m.body || '', ...(m.game_id ? { g: m.game_id } : {}) })

// Asks how to delete one or more messages. Deleting for everyone is offered only when every
// message is yours and was sent in the last 24 hours.
export function DeleteSheet({ messages, me, onClose, onDone }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const many = messages.length > 1
  const allMine = messages.every((m) => m.sender_id === me)
  const live = messages.filter((m) => !m.deleted_at)
  const recent = live.every((m) => Date.now() - new Date(m.created_at).getTime() < 24 * 60 * 60 * 1000)
  const canEveryone = allMine && live.length > 0 && recent

  async function remove(forEveryone) {
    setBusy(true)
    setError('')
    const { error: e } = await supabase.rpc('delete_messages', { p_message_ids: messages.map((m) => m.id), p_for_everyone: forEveryone })
    setBusy(false)
    if (e) {
      setError(friendlyDbError(e, "That didn't go through. Try again."))
      return
    }
    onDone(forEveryone)
  }

  return (
    <Sheet title={many ? `Delete ${messages.length} messages?` : 'Delete message?'} onClose={onClose}>
      {canEveryone ? (
        <p className="muted" style={{ margin: 0 }}>
          Deleting for everyone shows “This message was deleted” in its place, for both of you.
          {live.some((m) => !m.enc) && ' Messages from before chats were encrypted keep a private copy for 30 days in case the chat is reported.'}
        </p>
      ) : (
        allMine &&
        live.length > 0 && (
          <p className="muted" style={{ margin: 0 }}>
            It's been more than 24 hours, so you can only delete {many ? 'them' : 'it'} for yourself.
          </p>
        )
      )}
      <div className="sheet-actions">
        {canEveryone && (
          <button type="button" className="btn btn-danger" onClick={() => remove(true)} disabled={busy}>
            Delete for everyone
          </button>
        )}
        <button type="button" className="btn btn-secondary" onClick={() => remove(false)} disabled={busy}>
          Delete for me
        </button>
        <button type="button" className="btn-text" onClick={onClose} disabled={busy}>
          Cancel
        </button>
      </div>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
    </Sheet>
  )
}

// Your chats as tick boxes, up to 5. Used for forwarding and for sending a game.
function ChatChoices({ chosen, setChosen, max = MAX_CHATS }) {
  const inbox = useInbox()
  const blocks = useBlocks()
  const [query, setQuery] = useState('')
  const q = query.trim().replace(/^@/, '').toLowerCase()
  const chats = (inbox?.chats || []).filter((c) => !c.waiting && !blocks.isBlocked(c.otherId))
  const shown = q ? chats.filter((c) => c.otherName.toLowerCase().includes(q)) : chats

  function toggle(id) {
    setChosen((list) => (list.includes(id) ? list.filter((x) => x !== id) : list.length < max ? [...list, id] : list))
  }

  if (chats.length === 0) {
    return (
      <p className="muted" style={{ margin: 0 }}>
        You don't have any chats yet. Message a player from the Inbox first.
      </p>
    )
  }
  return (
    <>
      {chats.length > 6 && (
        <div className="field">
          <label htmlFor="chat-choice-search">Search your chats</label>
          <input id="chat-choice-search" type="search" autoComplete="off" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
      )}
      <p className="field-help" style={{ margin: 0 }}>
        Pick up to {max === 1 ? '1 chat' : `${max} chats`}.
      </p>
      <ul className="forward-list" aria-label="Your chats">
        {shown.map((c) => {
          const on = chosen.includes(c.id)
          return (
            <li key={c.id}>
              <label className={on ? 'forward-row on' : 'forward-row'}>
                <input type="checkbox" checked={on} disabled={!on && chosen.length >= max} onChange={() => toggle(c.id)} />
                <Avatar id={c.otherId} name={c.otherName} photo={c.otherPhoto} />
                <span className="chat-row-text">
                  <strong>{c.otherName}</strong>
                  {c.otherCourtName && <span className="chat-court">{c.otherCourtName}</span>}
                </span>
              </label>
            </li>
          )
        })}
      </ul>
    </>
  )
}

// Pick up to 5 of your chats to forward messages to.
export function ForwardSheet({ messages, onClose, onDone }) {
  const inbox = useInbox()
  const keys = useKeys()
  const [chosen, setChosen] = useState([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const max = Math.max(1, Math.min(MAX_CHATS, Math.floor(MAX_SENT / messages.length)))

  async function send() {
    setBusy(true)
    setError('')
    const entries = chosen.flatMap((cid) => {
      const chat = inbox.chatById(cid)
      return chat ? messages.map((m) => ({ chat, payload: payloadOf(m), forwarded: true })) : []
    })
    const { error: e } = await sendSealed(keys, entries)
    setBusy(false)
    if (e) {
      setError(friendlyDbError(e, "That didn't send. Try again."))
      return
    }
    inbox?.reload()
    onDone(chosen.length)
  }

  return (
    <Sheet title={messages.length > 1 ? `Forward ${messages.length} messages` : 'Forward message'} onClose={onClose}>
      <ChatChoices chosen={chosen} setChosen={setChosen} max={max} />
      <button type="button" className="btn btn-primary" onClick={send} disabled={busy || chosen.length === 0}>
        {busy ? 'Forwarding…' : chosen.length > 1 ? `Forward to ${chosen.length} chats` : 'Forward'}
      </button>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
    </Sheet>
  )
}

// From a game's page: send the game to up to 5 chats, with an optional note.
export function SendGameSheet({ game, onClose, onDone }) {
  const inbox = useInbox()
  const keys = useKeys()
  const [chosen, setChosen] = useState([])
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function send() {
    setBusy(true)
    setError('')
    const entries = chosen.map((cid) => inbox.chatById(cid)).filter(Boolean).map((chat) => ({ chat, payload: { t: note.trim(), g: game.id } }))
    const { error: e } = await sendSealed(keys, entries)
    setBusy(false)
    if (e) {
      setError(friendlyDbError(e, "That didn't send. Try again."))
      return
    }
    inbox?.reload()
    onDone(chosen.length)
  }

  return (
    <Sheet title="Send in a chat" onClose={onClose}>
      <ChatChoices chosen={chosen} setChosen={setChosen} />
      <div className="field">
        <label htmlFor="send-game-note">Add a note (optional)</label>
        <input id="send-game-note" maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
      </div>
      <button type="button" className="btn btn-primary" onClick={send} disabled={busy || chosen.length === 0}>
        {busy ? 'Sending…' : chosen.length > 1 ? `Send to ${chosen.length} chats` : 'Send'}
      </button>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
    </Sheet>
  )
}

// In a chat: pick an upcoming game to share. Your own games (organizing, joined or asked to
// join) come first.
export function PickGameSheet({ onClose, onPick }) {
  const data = useData()
  const auth = useAuth()
  const me = auth.user?.id
  const [query, setQuery] = useState('')
  const [mine, setMine] = useState({})

  // Spots change all the time, so get the latest games when the picker opens.
  const reloadGames = data.reload
  useEffect(() => {
    reloadGames()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (!me) return
    supabase
      .from('join_requests')
      .select('game_id, status')
      .eq('player_id', me)
      .in('status', ['pending', 'accepted'])
      .then(({ data: rows }) => setMine(Object.fromEntries((rows || []).map((r) => [r.game_id, r.status]))))
  }, [me])

  const now = Date.now()
  const q = query.trim().toLowerCase()
  const matches = (g) => {
    const court = data.courtById(g.court)
    return !q || [g.format, g.skill, court?.name, court?.area].some((x) => x && x.toLowerCase().includes(q))
  }
  // Private games are the organizer's to hand out, so only their own private games are offered here.
  const shareable = [...data.games, ...(data.privateGames || []).filter((g) => g.organizer?.id === me)].sort((a, b) => a.startsAt - b.startsAt)
  const upcoming = shareable.filter((g) => g.startsAt.getTime() > now && matches(g))
  const isMine = (g) => g.organizer?.id === me || mine[g.id]
  const yours = upcoming.filter(isMine)
  const others = upcoming.filter((g) => !isMine(g)).slice(0, 30)
  const label = (g) => (g.organizer?.id === me ? "You're organizing" : mine[g.id] === 'accepted' ? "You're in" : mine[g.id] === 'pending' ? 'Request waiting' : null)

  const row = (g) => {
    const court = data.courtById(g.court)
    const tag = label(g)
    return (
      <li key={g.id}>
        <button type="button" className="pick-game" onClick={() => onPick(g)}>
          <span className="pick-game-top">
            <strong>
              {g.format} · {g.skill}
            </strong>
            <span className={g.open > 0 ? 'pill pill-warm' : 'pill pill-closed'}>{g.open > 0 ? `${g.open} of ${g.total} open` : 'Full'}</span>
          </span>
          <span>
            {g.day}, {g.time}
          </span>
          {court && (
            <span className="muted">
              {court.name}, {court.area}
            </span>
          )}
          {tag && <span className="game-share-you">{tag}{g.private ? ' · Private' : ''}</span>}
        </button>
      </li>
    )
  }

  return (
    <Sheet title="Share a game" onClose={onClose}>
      <div className="field">
        <label htmlFor="pick-game-search">Search by court or format</label>
        <input id="pick-game-search" type="search" autoComplete="off" value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>
      {yours.length === 0 && others.length === 0 && (
        <p className="muted" style={{ margin: 0 }}>
          {q ? 'No upcoming games match that.' : 'No upcoming games yet.'}
        </p>
      )}
      {yours.length > 0 && (
        <section className="pick-game-group" aria-label="Your games">
          <span className="label">Your games</span>
          <ul className="forward-list">{yours.map(row)}</ul>
        </section>
      )}
      {others.length > 0 && (
        <section className="pick-game-group" aria-label="Upcoming games">
          <span className="label">Upcoming games</span>
          <ul className="forward-list">{others.map(row)}</ul>
        </section>
      )}
    </Sheet>
  )
}
