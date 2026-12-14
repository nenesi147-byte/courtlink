import { useCallback, useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { supabase } from '../lib/supabase.js'
import { useData } from '../lib/data.jsx'
import { useAuth } from '../lib/auth.jsx'
import { friendlyDbError, useInbox } from '../lib/inbox.jsx'
import BackButton from '../components/BackButton.jsx'
import DataGate from '../components/DataGate.jsx'
import Avatar from '../components/Avatar.jsx'
import ShareGame from '../components/ShareGame.jsx'
import { useBlocks } from '../lib/blocks.jsx'
import NotFound from './NotFound.jsx'
import { useTitle } from '../lib/useTitle.js'
import ReportButton from '../components/ReportButton.jsx'
import PlayerName from '../components/PlayerName.jsx'
import { LockIcon } from '../components/Icons.jsx'

const NOTE_MAX = 300
const STATUS_ORDER = { pending: 0, accepted: 1, declined: 2, withdrawn: 3 }
const STATUS_LABEL = { pending: 'Waiting', accepted: 'In', declined: 'Declined', withdrawn: 'Withdrew' }

export default function GamePage() {
  return (
    <DataGate>
      <GameReady />
    </DataGate>
  )
}

function GameReady() {
  const { id } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const { gameById, openGame, linkedTried, courtById, placeOf, isUpcoming, reload } = useData()
  const auth = useAuth()
  const inbox = useInbox()
  const blocks = useBlocks()
  const me = auth.user?.id ?? null
  const game = gameById(id)
  const court = game ? courtById(game.court) : null
  const mine = Boolean(me && game?.organizer?.id === me)
  const waiting = Boolean(game?.waiting)
  const [iLead, setILead] = useState(false)
  const [declining, setDeclining] = useState(false)
  const [declineReason, setDeclineReason] = useState('')
  const [deciding, setDeciding] = useState('')
  const [decideError, setDecideError] = useState('')

  const [confirming, setConfirming] = useState(false)
  const [cancelError, setCancelError] = useState('')
  const [busy, setBusy] = useState(false)

  // A player's own request for this game, and every request if you organize it.
  const [myRequest, setMyRequest] = useState({ loaded: false, row: null })
  const [requests, setRequests] = useState(null)
  const [writing, setWriting] = useState(false)
  const [note, setNote] = useState('')
  const [acting, setActing] = useState(false)
  const [actionError, setActionError] = useState('')
  const [justSent, setJustSent] = useState(false)
  const [confirmLeave, setConfirmLeave] = useState(false)

  const loadMine = useCallback(async () => {
    if (!me || !game || mine) return
    const { data } = await supabase.from('join_requests').select('id, status').eq('game_id', game.id).eq('player_id', me).maybeSingle()
    setMyRequest({ loaded: true, row: data || null })
  }, [me, game?.id, mine]) // eslint-disable-line react-hooks/exhaustive-deps

  const loadRequests = useCallback(async () => {
    if (!mine) return
    const { data, error } = await supabase
      .from('join_requests')
      .select('id, player_id, player_name, player_is_teen, status, created_at')
      .eq('game_id', game.id)
      .order('created_at')
    if (!error) setRequests(data.slice().sort((a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status]))
  }, [mine, game?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  // Moving from one game to another starts fresh.
  useEffect(() => {
    setMyRequest({ loaded: false, row: null })
    setRequests(null)
    setWriting(false)
    setJustSent(false)
    setConfirmLeave(false)
    setActionError('')
  }, [id])

  useEffect(() => {
    loadMine()
    loadRequests()
  }, [loadMine, loadRequests])

  // For a game that's waiting for approval: am I one of the court's pioneers?
  const waitingCourt = waiting && me ? game.court : null
  useEffect(() => {
    setILead(false)
    setDeclining(false)
    if (!waitingCourt) return
    let stop = false
    supabase
      .from('court_pioneers')
      .select('pioneer_id')
      .eq('court_id', waitingCourt)
      .eq('pioneer_id', me)
      .maybeSingle()
      .then(({ data }) => !stop && setILead(Boolean(data)))
    return () => {
      stop = true
    }
  }, [waitingCourt, me])

  // A game that isn't in this person's lists, such as a private game opened from its link, is looked up by itself.
  const [linkFailed, setLinkFailed] = useState(false)
  const lookUp = !game && !linkedTried(id)
  useEffect(() => {
    if (!lookUp) return
    setLinkFailed(false)
    openGame(id).catch(() => setLinkFailed(true))
  }, [lookUp, id, openGame])

  useTitle(game && court ? `${game.format} at ${court.name}` : lookUp ? 'Game' : 'Game not found')
  if (lookUp && !linkFailed) return <div className="page"><div className="skeleton" aria-label="Loading the game" /></div>
  if (lookUp && linkFailed) {
    return (
      <div className="page page-narrow">
        <BackButton />
        <p className="note-warm" role="alert">We couldn't load this game. Check your connection and try again.</p>
        <button type="button" className="btn btn-secondary" style={{ alignSelf: 'flex-start' }} onClick={() => { setLinkFailed(false); openGame(id).catch(() => setLinkFailed(true)) }}>
          Try again
        </button>
      </div>
    )
  }
  if (!game || !court) return <NotFound what="game" />
  const isPrivate = Boolean(game.private)

  const city = placeOf(court)
  const full = game.open <= 0
  const started = !isUpcoming(game)
  // A game whose organizer has left CourtLink can't take requests.
  const noOrganizer = !game.organizer
  const organizerName = game.organizer?.name || game.hostName || 'Organizer'
  const next = encodeURIComponent(location.pathname)
  const myChat = me && inbox && game.organizer ? inbox.chatWith(game.organizer.id) : null

  const facts = [
    ['Format', game.format],
    ['Skill level', game.skill],
    ['Cost', game.cost],
    ['Spots', full ? 'Full' : `${game.open} of ${game.total} open`],
    ['Ages', game.age],
    ['Court type', court.typeLabel],
  ]

  async function run(action, fallback) {
    setActing(true)
    setActionError('')
    const result = await action()
    setActing(false)
    if (result.error) {
      setActionError(friendlyDbError(result.error, fallback))
      return null
    }
    return result
  }

  async function sendRequest(e) {
    e.preventDefault()
    const result = await run(() => supabase.rpc('request_to_join', { p_game_id: game.id, p_note: note.trim() || null }), "Your request didn't send. Try again.")
    if (!result) return
    setWriting(false)
    setNote('')
    setJustSent(true)
    await Promise.all([loadMine(), reload()])
    inbox?.reload()
  }

  // Opens your chat with the organizer and notes which game it's about (once per game).
  async function askOrganizer() {
    const result = await run(() => supabase.rpc('start_chat', { p_game_id: game.id }), "We couldn't open a chat. Try again.")
    if (!result) return
    inbox?.reload()
    navigate(`/inbox/${result.data}`)
  }

  async function withdraw() {
    const result = await run(() => supabase.rpc('withdraw_request', { p_request_id: myRequest.row.id }), "That didn't go through. Try again.")
    if (!result) return
    setConfirmLeave(false)
    setJustSent(false)
    await Promise.all([loadMine(), reload()])
    inbox?.reload()
  }

  async function answer(requestId, accept) {
    const result = await run(() => supabase.rpc('respond_to_request', { p_request_id: requestId, p_accept: accept }), "That didn't go through. Try again.")
    if (!result) return
    await Promise.all([loadRequests(), reload()])
    inbox?.reload()
  }

  // A pioneer of the court approves a waiting game, or declines it with a reason the organizer sees.
  async function decide(approve) {
    setDeciding(approve ? 'yes' : 'no')
    setDecideError('')
    const { error } = await supabase.rpc('decide_game', { p_game: game.id, p_approve: approve, p_reason: approve ? null : declineReason.trim() })
    if (error) {
      setDeciding('')
      setDecideError(friendlyDbError(error, "That didn't go through. Try again."))
      return
    }
    await reload()
    setDeciding('')
    if (!approve) navigate(`/courts/${court.id}?declined=1`, { replace: true })
  }

  async function cancelGame() {
    setBusy(true)
    setCancelError('')
    const { error } = await supabase.from('games').update({ status: 'cancelled' }).eq('id', game.id)
    if (error) {
      setCancelError("We couldn't cancel the game. Try again.")
      setBusy(false)
      return
    }
    await reload()
    inbox?.reload()
    navigate('/profile?cancelled=1', { replace: true })
  }

  const errorLine = actionError ? (
    <p className="form-error" role="alert">
      {actionError}
    </p>
  ) : null

  let action
  if (mine) {
    action = (
      <div className="card organizer-card">
        <span className="label">You're organizing this game</span>
        {!started && !full && !waiting && <ShareGame game={game} court={court} city={city} prominent privateGame={isPrivate} />}
        <h2 style={{ margin: 0, fontSize: 17 }}>Requests</h2>
        {requests === null && <p className="muted">Loading requests…</p>}
        {requests?.length === 0 && <p className="muted">No requests yet. When players ask to join, they show up here and in your Inbox.</p>}
        {requests?.length > 0 && (
          <ul className="request-list">
            {requests.map((r) => {
              const chat = inbox?.chatWith(r.player_id)
              return (
                <li key={r.id} className="request-row">
                  {/* A teen's photo is only for the pioneers of their court, so a teen shows letters here. */}
                  <Avatar id={r.player_is_teen ? null : r.player_id} name={r.player_name} photo={r.player_is_teen ? null : undefined} />
                  <span className="request-who">
                    {r.player_is_teen ? <strong>{r.player_name}</strong> : <Link to={`/players/${r.player_id}`}>{r.player_name}</Link>}
                    <span className="chip-row" style={{ gap: 6 }}>
                      <span className={`pill status-pill status-${r.status}`}>{STATUS_LABEL[r.status]}</span>
                      {r.player_is_teen && <span className="pill pill-ink">Teen</span>}
                    </span>
                  </span>
                  <span className="request-actions">
                    {r.status === 'pending' && !started && (
                      <>
                        <button type="button" className="btn btn-primary btn-small" onClick={() => answer(r.id, true)} disabled={acting || full}>
                          Accept
                        </button>
                        <button type="button" className="btn btn-secondary btn-small" onClick={() => answer(r.id, false)} disabled={acting}>
                          Decline
                        </button>
                      </>
                    )}
                    {chat && (
                      <Link className="btn btn-secondary btn-small" to={`/inbox/${chat.id}`}>
                        Chat
                      </Link>
                    )}
                  </span>
                </li>
              )
            })}
          </ul>
        )}
        {full && requests?.some((r) => r.status === 'pending') && <p className="muted">The game is full, so you can't accept more players.</p>}
        {errorLine}
        {!confirming && !started && !waiting && (
          <Link className="btn btn-secondary" to={`/games/${game.id}/edit`}>
            Edit game
          </Link>
        )}
        {!confirming ? (
          <button type="button" className="btn btn-secondary" onClick={() => setConfirming(true)} disabled={started}>
            Cancel game
          </button>
        ) : (
          <div className="confirm-row" role="group" aria-label="Confirm cancelling">
            <p>Cancel this game? It will disappear from CourtLink, and players you're chatting with will be told. This can't be undone.</p>
            <button type="button" className="btn btn-danger" onClick={cancelGame} disabled={busy}>
              {busy ? 'Cancelling…' : 'Yes, cancel game'}
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => setConfirming(false)} disabled={busy}>
              Keep it
            </button>
          </div>
        )}
        {cancelError && <p className="form-error">{cancelError}</p>}
      </div>
    )
  } else if (noOrganizer) {
    action = <p className="note-dashed">The player who posted this game is no longer on CourtLink, so it can't take requests.</p>
  } else if (waiting) {
    action = iLead ? (
      <div className="card organizer-card">
        <span className="label">You help lead {court.name}</span>
        {!declining ? (
          <>
            <button type="button" className="btn btn-primary" disabled={Boolean(deciding)} onClick={() => decide(true)}>
              {deciding === 'yes' ? 'Approving…' : 'Approve this game'}
            </button>
            <button type="button" className="btn btn-secondary" disabled={Boolean(deciding)} onClick={() => setDeclining(true)}>
              Decline
            </button>
          </>
        ) : (
          <form
            className="confirm-row"
            onSubmit={(e) => {
              e.preventDefault()
              decide(false)
            }}
          >
            <label htmlFor="decline-reason">Why are you declining it? The organizer sees this.</label>
            <input id="decline-reason" className="admin-input" maxLength={200} value={declineReason} onChange={(e) => setDeclineReason(e.target.value)} />
            <button type="submit" className="btn btn-danger" disabled={Boolean(deciding) || declineReason.trim().length < 3}>
              {deciding === 'no' ? 'Declining…' : 'Decline this game'}
            </button>
            <button type="button" className="btn btn-secondary" disabled={Boolean(deciding)} onClick={() => setDeclining(false)}>
              Back
            </button>
          </form>
        )}
        {decideError && (
          <p className="form-error" role="alert">
            {decideError}
          </p>
        )}
      </div>
    ) : null
  } else if (started) {
    action = <p className="muted">This game has already started.</p>
  } else if (!auth.user) {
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
  } else if (auth.isLocked) {
    action =
      auth.profile?.account_status === 'pending_parent' ? (
        <p className="note-warm">
          Your account is waiting for a parent or guardian to approve it. Until then you can browse games, but not join them.{' '}
          <Link to="/profile">See who we asked</Link>
        </p>
      ) : (
        <p className="note-warm">Your account is suspended, so you can browse games but not join them.</p>
      )
  } else if (blocks.isBlocked(game.organizer?.id)) {
    action = (
      <p className="note-dashed">
        You blocked {organizerName}, so you can't ask to join their games. <Link to={`/players/${game.organizer.id}`}>Unblock them</Link> to change that.
      </p>
    )
  } else if (!myRequest.loaded) {
    action = <div className="skeleton" style={{ height: 48 }} />
  } else {
    const status = myRequest.row?.status
    const chatButton = auth.isTeen ? null : (
      <button type="button" className="btn btn-secondary" onClick={askOrganizer} disabled={acting}>
        {myChat ? `Open chat with ${organizerName}` : 'Ask the organizer a question'}
      </button>
    )

    if (status === 'pending') {
      action = (
        <>
          <p className="note-warm" role="status">
            {justSent ? 'Request sent. ' : ''}
            {organizerName} will accept or decline it. {auth.isTeen ? 'Check back here for the answer.' : "You'll see the answer in your Inbox."}
          </p>
          {chatButton}
          <button type="button" className="btn-text" style={{ alignSelf: 'flex-start' }} onClick={withdraw} disabled={acting}>
            Cancel my request
          </button>
          {errorLine}
        </>
      )
    } else if (status === 'accepted') {
      action = (
        <>
          <p className="note-ok" role="status">
            You're in. See you at the court.
          </p>
          {chatButton}
          {!confirmLeave ? (
            <button type="button" className="btn-text" style={{ alignSelf: 'flex-start' }} onClick={() => setConfirmLeave(true)}>
              I can't make it
            </button>
          ) : (
            <div className="confirm-row" role="group" aria-label="Confirm leaving">
              <p>Give up your spot? The organizer will be told, and the spot opens for someone else.</p>
              <button type="button" className="btn btn-danger" onClick={withdraw} disabled={acting}>
                Yes, give up my spot
              </button>
              <button type="button" className="btn btn-secondary" onClick={() => setConfirmLeave(false)} disabled={acting}>
                Keep my spot
              </button>
            </div>
          )}
          {errorLine}
        </>
      )
    } else if (status === 'declined') {
      action = (
        <>
          <p className="note-dashed">{organizerName} declined your request for this game. There are more games on Explore.</p>
          {chatButton}
        </>
      )
    } else if (full) {
      action = (
        <>
          <p className="muted">This game is full.</p>
          {chatButton}
          {errorLine}
        </>
      )
    } else if (writing) {
      action = (
        <form className="card request-form" onSubmit={sendRequest}>
          <label htmlFor="join-note" className="label">
            Note to {organizerName} (optional)
          </label>
          <textarea
            id="join-note"
            rows={3}
            maxLength={NOTE_MAX}
            value={note}
            placeholder="For example: I play guard and can bring a ball."
            onChange={(e) => setNote(e.target.value)}
          />
          <span className="field-help">
            {auth.isTeen ? "Teens can't chat with adults, so this note is all the organizer sees." : 'This starts a private chat with the organizer about this game.'}
          </span>
          <button type="submit" className="btn btn-primary" disabled={acting}>
            {acting ? 'Sending…' : 'Send request'}
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => setWriting(false)} disabled={acting}>
            Not now
          </button>
          {errorLine}
        </form>
      )
    } else {
      action = (
        <>
          <button type="button" className="btn btn-primary" onClick={() => setWriting(true)}>
            Request to join
          </button>
          {chatButton}
          {auth.isTeen && <p className="muted" style={{ fontSize: 13 }}>Teens can't chat with adults.</p>}
          {status === 'withdrawn' && <p className="muted" style={{ fontSize: 13 }}>You withdrew earlier. You can ask again.</p>}
          {errorLine}
        </>
      )
    }
  }

  return (
    <div className="page">
      <BackButton />
      {params.get('saved') === '1' && mine && (
        <p className="note-warm" role="status">
          Your changes are saved. Players who joined or asked to join have been told.
        </p>
      )}
      {params.get('posted') === '1' && mine && !waiting && (
        <p className="note-warm" role="status">
          {isPrivate
            ? "Your private game is ready. It won't show on Explore, so send the link to the players you want."
            : `Your game is live. Players in ${city?.name} can find it on Explore now.`}
        </p>
      )}
      {waiting && (
        <p className="note-warm" role="status">
          {mine
            ? `This game is waiting for the pioneers of ${court.name}. Nobody else can see it until one of them approves it. You'll be told either way.`
            : iLead
              ? 'This game is waiting for your approval. Players can\'t see it until a pioneer of this court approves it.'
              : "This game is waiting for the court's pioneers to approve it. Players can't see it yet."}
        </p>
      )}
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
      {isPrivate && (
        <p className="private-note">
          <LockIcon width="16" height="16" />
          <span>
            {mine
              ? "Private game. It isn't on Explore, the map or the court's page. Only people with the link can open it and ask to join."
              : "Private game. Only people with the link can open it. Ask to join like any other game."}
          </span>
        </p>
      )}
      {game.editedAt && (
        <p className="muted" style={{ margin: 0 }}>
          The organizer changed this game on {game.editedAt.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: game.timezone || undefined })}.
        </p>
      )}

      <dl className="facts">
        {facts.map(([k, v]) => (
          <div className="fact" key={k}>
            <dt className="label">{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>

      <div className="card" style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Avatar id={game.organizer?.id} name={organizerName} photo={game.organizer ? game.organizer.photo : null} />
        <span style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <span className="label">Organizer</span>
          {game.organizer ? (
            <PlayerName id={game.organizer.id} name={organizerName} courtId={game.organizer.courtId} courtName={game.organizer.courtName} />
          ) : (
            <strong>{organizerName}</strong>
          )}
        </span>
      </div>

      <Link to={`/courts/${court.id}`} className="btn-text" style={{ alignSelf: 'flex-start', padding: 0 }}>
        View court details
      </Link>

      {action}

      {!mine && !noOrganizer && !started && !waiting && !isPrivate && <ShareGame game={game} court={court} city={city} />}

      {!auth.user && !noOrganizer && (
        <p className="muted" style={{ fontSize: 13 }}>
          CourtLink helps basketball players find courts and open games near them. It's free.
        </p>
      )}

      {!game.isFree && !noOrganizer && <p className="muted" style={{ fontSize: 13 }}>CourtLink doesn't handle money. Pay at the court, and never pay a stranger in advance.</p>}

      {!mine && <ReportButton kind="game" targetId={game.id} />}
    </div>
  )
}
