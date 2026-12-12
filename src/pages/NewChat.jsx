import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { supabase } from '../lib/supabase.js'
import { useAuth } from '../lib/auth.jsx'
import { useBlocks } from '../lib/blocks.jsx'
import { friendlyDbError, teenCards, useInbox } from '../lib/inbox.jsx'
import { useKeys } from '../lib/keys.jsx'
import { linkedGameId } from '../lib/share.js'
import { useTitle } from '../lib/useTitle.js'
import { BackIcon } from '../components/Icons.jsx'
import Avatar from '../components/Avatar.jsx'

const MAX_LENGTH = 1000

// Start a chat with any adult player by their username. If you haven't chatted before, your
// first message arrives as a message request. Opened from a profile, the player is already picked.
// The message is end to end encrypted, so the player needs a chat key first. Everyone gets one the
// first time they open CourtLink after private chats became encrypted.
export default function NewChat() {
  useTitle('New message')
  const [params] = useSearchParams()
  const to = params.get('to')
  const navigate = useNavigate()
  const auth = useAuth()
  const inbox = useInbox()
  const blocks = useBlocks()
  const keys = useKeys()
  const [query, setQuery] = useState('')
  // Whether the picked player can get encrypted messages yet: 'checking', 'yes' or 'no'.
  const [reachable, setReachable] = useState('checking')
  const [results, setResults] = useState({ status: 'idle', list: [] })
  const [person, setPerson] = useState(null)
  const [lookup, setLookup] = useState(to ? 'loading' : 'idle')
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')

  const isTeen = auth.isTeen
  useEffect(() => {
    if (!to) return
    let stop = false
    // A teen looks another teen up through their card: other teens' profiles aren't listed.
    const find = isTeen
      ? teenCards([to]).then((cards) => ({ data: cards.get(to) ? { ...cards.get(to), teen: true } : null, error: null }))
      : supabase.from('profiles').select('id, display_name, username, home_court_name, photo_path').eq('id', to).maybeSingle()
    find
      .then(({ data, error: e }) => {
        if (stop) return
        if (data) setPerson(data)
        setLookup(e ? 'error' : data ? 'ready' : 'missing')
      })
      .catch(() => !stop && setLookup('error'))
    return () => {
      stop = true
    }
  }, [to, isTeen])

  const personId = person?.id
  const activeKeys = keys?.activeKeys
  const plain = Boolean(keys?.plain)
  useEffect(() => {
    if (!personId || !activeKeys) return
    // Teen chats have no keys, so there is nothing to wait for.
    if (plain) {
      setReachable('yes')
      return
    }
    let stop = false
    setReachable('checking')
    activeKeys([personId], true)
      .then((found) => !stop && setReachable(found[personId] ? 'yes' : 'no'))
      .catch(() => !stop && setReachable('yes'))
    return () => {
      stop = true
    }
  }, [personId, activeKeys, plain])

  // Already chatting with them: open that chat instead.
  const existing = person ? inbox?.chatWith(person.id) : null
  useEffect(() => {
    if (existing) navigate(`/inbox/${existing.id}`, { replace: true })
  }, [existing, navigate])

  const q = query.trim().replace(/^@/, '').toLowerCase()
  useEffect(() => {
    if (q.length < 2) {
      setResults({ status: 'idle', list: [] })
      return
    }
    let stop = false
    setResults((r) => ({ ...r, status: 'loading' }))
    const timer = setTimeout(async () => {
      const { data, error: e } = await supabase.rpc('find_players', { p_query: q })
      if (!stop) setResults({ status: e ? 'error' : 'ready', list: data || [] })
    }, 250)
    return () => {
      stop = true
      clearTimeout(timer)
    }
  }, [q])

  async function send(e) {
    e?.preventDefault()
    const body = draft.trim()
    if (!body || sending) return
    setSending(true)
    setError('')
    const me = auth.user.id
    const pair = { userA: me < person.id ? me : person.id, userB: me < person.id ? person.id : me, otherName: name }
    const gameId = linkedGameId(body)
    const { data: chatId, error: e2 } = await keys.sealAndSend(pair, { t: body, ...(gameId ? { g: gameId } : {}) }, (sealed) =>
      supabase.rpc('send_first_message', { p_user: person.id, p_body: sealed.body, p_enc: sealed.enc }),
    )
    setSending(false)
    if (e2) {
      setError(friendlyDbError(e2, "Your message didn't send. Try again."))
      return
    }
    await inbox?.reload()
    navigate(`/inbox/${chatId}`, { replace: true })
  }

  const name = person?.display_name || person?.username
  const itsMe = person && person.id === auth.user?.id
  const blocked = person && blocks.isBlocked(person.id)

  return (
    <div className="chat-page">
      <Link className="btn-text phone-only chat-back" to="/inbox" data-back="">
        <BackIcon />
        Inbox
      </Link>
      <h1 className="chat-title">New message</h1>

      {!person && lookup === 'idle' && (
        <div className="field">
          <label htmlFor="find-player">To</label>
          <input
            id="find-player"
            type="search"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            placeholder="Search by username"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            // eslint-disable-next-line jsx-a11y/no-autofocus
            autoFocus
          />
          {q.length < 2 && <p className="field-help">Type the first letters of their username.</p>}
          {results.status === 'error' && <p className="form-error">We couldn't search right now. Try again.</p>}
          {results.status === 'ready' && results.list.length === 0 && <p className="field-help">No players found with a username starting with “{q}”.</p>}
          {results.list.length > 0 && (
            <ul className="find-list" aria-label="Players">
              {results.list.map((p) => (
                <li key={p.id}>
                  <button type="button" className="find-row" onClick={() => setPerson(p)}>
                    <Avatar id={p.id} name={p.username} photo={p.photo_path} teen={Boolean(p.teen)} />
                    <span className="chat-row-text">
                      <strong>{p.username}</strong>
                      {p.home_court_name && <span className="chat-court">{p.home_court_name}</span>}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {lookup === 'loading' && <div className="skeleton" />}
      {(lookup === 'missing' || lookup === 'error') && (
        <p className="note-dashed">{lookup === 'error' ? "We couldn't load that player. Check your connection and try again." : "We couldn't find that player."}</p>
      )}

      {person && !existing && (
        <>
          <div className="find-picked">
            <Avatar id={person.id} name={name} photo={person.photo_path} teen={Boolean(person.teen)} />
            <span className="chat-row-text">
              <strong>{name}</strong>
              {person.home_court_name && <span className="chat-court">{person.home_court_name}</span>}
            </span>
            {!to && (
              <button type="button" className="btn-text" onClick={() => setPerson(null)}>
                Change
              </button>
            )}
          </div>
          {itsMe ? (
            <p className="note-dashed">That's you.</p>
          ) : blocked ? (
            <p className="note-dashed">
              You blocked {name}. <Link to={`/players/${person.id}`}>Unblock them</Link> to send a message.
            </p>
          ) : reachable === 'no' ? (
            <p className="note-dashed">
              {name} hasn't opened CourtLink since chats became end to end encrypted, so they can't get messages yet. Try again once they've been back.
            </p>
          ) : (
            <>
              <p className="muted" style={{ margin: 0 }}>
                {name} gets this as a message request. You can send more once they accept.
              </p>
              <form className="composer" onSubmit={send}>
                <label htmlFor="first-draft" className="visually-hidden">
                  Message {name}
                </label>
                <textarea
                  id="first-draft"
                  rows={3}
                  value={draft}
                  maxLength={MAX_LENGTH}
                  placeholder={`Message ${name}`}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) send(e)
                  }}
                />
                <button type="submit" className="btn btn-primary" disabled={sending || !draft.trim()}>
                  {sending ? 'Sending…' : 'Send'}
                </button>
              </form>
              <p className="chat-safety">Meet at the court. Don't share your home address, and never send money before the game.</p>
              {plain && <p className="chat-safety">Teen chats aren't private from CourtLink. Its reviewers can read a chat when someone reports it.</p>}
            </>
          )}
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
        </>
      )}
    </div>
  )
}
