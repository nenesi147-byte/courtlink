import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { supabase } from '../lib/supabase.js'
import { useAuth } from '../lib/auth.jsx'
import { useData } from '../lib/data.jsx'
import { friendlyDbError } from '../lib/inbox.jsx'
import { Sheet } from './Controls.jsx'
import { Field } from './Form.jsx'
import ShareCourt from './ShareCourt.jsx'
import { rememberInvite } from '../lib/invite.js'

const ROLES = [
  { key: 'started', label: 'I started the regular run here' },
  { key: 'coach', label: 'I coach here' },
  { key: 'owner', label: 'I own the court' },
  { key: 'staff', label: 'I work here' },
  { key: 'other', label: 'Something else' },
]

function longDate(at) {
  return new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
}

// A court's community: its pioneer and members. Players ask to join, and the pioneer approves.
// The pioneer can remove members and cancel games at the court.
export default function CourtPeople({ court, games }) {
  const auth = useAuth()
  const data = useData()
  const [params] = useSearchParams()
  const invited = params.get('join') === '1'
  const section = useRef(null)
  const [people, setPeople] = useState(null)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [claiming, setClaiming] = useState(false)

  const load = useCallback(async () => {
    const { data: rows } = await supabase.rpc('court_people', { p_court: court.id })
    setPeople(rows || null)
  }, [court.id])

  useEffect(() => {
    load()
  }, [load, auth.user?.id])

  // Someone who opened an invite link lands on the part of the page where they can join.
  // If they still need an account, they're brought back here after signing up.
  useEffect(() => {
    if (invited && people) section.current?.scrollIntoView({ block: 'center' })
    if (invited && people?.pioneer && !auth.user) rememberInvite(court.id)
  }, [invited, Boolean(people), auth.user]) // eslint-disable-line react-hooks/exhaustive-deps

  async function run(key, fn, args, after) {
    setBusy(key)
    setError('')
    const { error: err } = await supabase.rpc(fn, args)
    if (err) setError(friendlyDbError(err, "That didn't go through. Try again."))
    await load()
    if (!err && after) await after()
    setBusy('')
    return !err
  }

  if (!people) return null
  const me = auth.user?.id
  const adultActive = Boolean(me && auth.profile && !auth.isTeen && auth.profile.account_status === 'active')
  const pioneer = people.pioneer
  const myName = auth.profile?.display_name || 'Your name'

  return (
    <section className="card court-people" aria-labelledby="court-people-title" ref={section}>
      <h2 id="court-people-title">Court community</h2>
      {pioneer ? (
        <p style={{ margin: 0 }}>
          Pioneer: <Link to={`/players/${pioneer.id}`}>{pioneer.name}</Link>
        </p>
      ) : (
        <p className="muted" style={{ margin: 0 }}>
          This court has no pioneer yet. A pioneer leads the court's community and approves its members.
        </p>
      )}
      {(people.members.length > 0 || people.younger_members > 0) && (
        <p style={{ margin: 0 }}>
          Members:{' '}
          {people.members.map((m, i) => (
            <span key={m.id}>
              {i > 0 && ', '}
              {m.teen ? m.name : <Link to={`/players/${m.id}`}>{m.name}</Link>}
            </span>
          ))}
          {people.younger_members > 0 && (
            <span className="muted">
              {people.members.length > 0 ? ' and ' : ''}
              {people.younger_members} younger {people.younger_members === 1 ? 'player' : 'players'}
            </span>
          )}
        </p>
      )}

      {pioneer && !me && (
        <p className={invited ? 'note-warm' : 'muted'} style={{ margin: 0 }}>
          {invited ? `You're invited to join ${court.name}. ` : ''}
          <Link to={`/signup?next=${encodeURIComponent(`/courts/${court.id}?join=1`)}`}>Create a free account</Link> or{' '}
          <Link to={`/login?next=${encodeURIComponent(`/courts/${court.id}?join=1`)}`}>log in</Link> to join this court.
        </p>
      )}

      {pioneer && me && !people.i_lead && (
        <Membership
          court={court}
          people={people}
          myName={myName}
          busy={busy}
          onJoin={() => run('join', 'ask_to_join_court', { p_court: court.id }, auth.reloadProfile)}
          onLeave={() => run('leave', 'leave_court', { p_court: court.id }, auth.reloadProfile)}
        />
      )}

      {people.i_lead && <PioneerTools court={court} games={games} people={people} busy={busy} run={run} reloadGames={data.reload} me={me} />}

      {adultActive && !people.i_lead && (
        people.my_claim === 'open' ? (
          <p className="note-dashed" style={{ margin: 0 }}>
            Your claim to lead this court is being reviewed. CourtLink may email you to confirm.
          </p>
        ) : (
          <button type="button" className="btn-text" style={{ alignSelf: 'flex-start', padding: 0 }} onClick={() => setClaiming(true)}>
            {pioneer ? 'Think you should lead this court? Tell CourtLink' : 'Do you lead this court? Claim it'}
          </button>
        )
      )}

      <ShareCourt court={court} place={data.placeOf(court)?.name} hasPioneer={Boolean(pioneer)} />

      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {claiming && <ClaimSheet court={court} onClose={() => setClaiming(false)} onSent={load} />}
    </section>
  )
}

function Membership({ court, people, myName, busy, onJoin, onLeave }) {
  const status = people.my_status
  const elsewhere = people.my_home_court && people.my_home_court.id !== court.id ? people.my_home_court : null
  if (status === 'member') {
    return (
      <div className="people-actions" style={{ alignItems: 'center' }}>
        <p style={{ margin: 0 }}>
          You're a member. Your name shows as{' '}
          <strong>
            {myName} · {court.name}
          </strong>
          .
        </p>
        <button type="button" className="btn btn-secondary btn-small" disabled={Boolean(busy)} onClick={onLeave}>
          Leave court
        </button>
      </div>
    )
  }
  if (status === 'pending') {
    return (
      <div className="people-actions" style={{ alignItems: 'center' }}>
        <p style={{ margin: 0 }}>Your request to join is waiting for the pioneer.</p>
        <button type="button" className="btn btn-secondary btn-small" disabled={Boolean(busy)} onClick={onLeave}>
          Cancel request
        </button>
      </div>
    )
  }
  if (status === 'declined' && people.asked_again_after && new Date(people.asked_again_after) > new Date()) {
    return (
      <p className="muted" style={{ margin: 0 }}>
        The pioneer declined your request. You can ask again after {longDate(people.asked_again_after)}.
      </p>
    )
  }
  if (elsewhere) {
    return (
      <p className="muted" style={{ margin: 0 }}>
        You're a member of <Link to={`/courts/${elsewhere.id}`}>{elsewhere.name}</Link>. Leave it first to join this court.
      </p>
    )
  }
  return (
    <div className="people-actions" style={{ flexDirection: 'column', alignItems: 'flex-start' }}>
      <button type="button" className="btn btn-primary" disabled={Boolean(busy)} onClick={onJoin}>
        {busy === 'join' ? 'Sending…' : 'Join this court'}
      </button>
      <p className="muted" style={{ margin: 0, fontSize: 13 }}>
        The pioneer approves members. Once you're in, your name shows as {myName} · {court.name}.
      </p>
    </div>
  )
}

function PioneerTools({ court, games, people, busy, run, reloadGames, me }) {
  const [removing, setRemoving] = useState('')
  const [cancelling, setCancelling] = useState('')
  const [reason, setReason] = useState('')
  const others = games.filter((g) => g.organizer?.id !== me)

  return (
    <div className="court-people" style={{ display: 'flex', flexDirection: 'column' }}>
      <h3 style={{ margin: '6px 0 0', fontSize: 16 }}>Pioneer tools</h3>

      <div>
        <span className="label">Asking to join</span>
        {people.requests?.length ? (
          <ul className="people-list">
            {people.requests.map((r) => (
              <li key={r.id}>
                <span>
                  {r.name}
                  {r.teen && <span className="muted"> · under 18</span>}
                </span>
                <span className="people-actions">
                  <button type="button" className="btn btn-primary btn-small" disabled={Boolean(busy)} onClick={() => run(`ok-${r.id}`, 'decide_court_member', { p_court: court.id, p_player: r.id, p_approve: true })}>
                    Approve {r.name}
                  </button>
                  <button type="button" className="btn btn-secondary btn-small" disabled={Boolean(busy)} onClick={() => run(`no-${r.id}`, 'decide_court_member', { p_court: court.id, p_player: r.id, p_approve: false })}>
                    Decline
                  </button>
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted" style={{ margin: 0 }}>
            Nobody is waiting.
          </p>
        )}
      </div>

      <div>
        <span className="label">Members</span>
        <ul className="people-list">
          {people.members
            .filter((m) => m.id !== me)
            .map((m) => (
              <li key={m.id}>
                {m.teen ? (
                  <span>
                    {m.name}
                    <span className="muted"> · under 18</span>
                  </span>
                ) : (
                  <Link to={`/players/${m.id}`}>{m.name}</Link>
                )}
                {removing === m.id ? (
                  <span className="people-actions">
                    <button
                      type="button"
                      className="btn btn-danger btn-small"
                      disabled={Boolean(busy)}
                      onClick={async () => {
                        await run(`rm-${m.id}`, 'remove_court_member', { p_court: court.id, p_player: m.id })
                        setRemoving('')
                      }}
                    >
                      Yes, remove {m.name}
                    </button>
                    <button type="button" className="btn btn-secondary btn-small" onClick={() => setRemoving('')}>
                      Keep
                    </button>
                  </span>
                ) : (
                  <button type="button" className="btn btn-secondary btn-small btn-quiet-danger" onClick={() => setRemoving(m.id)}>
                    Remove
                  </button>
                )}
              </li>
            ))}
          {people.members.filter((m) => m.id !== me).length === 0 && (
            <li className="muted">No other members yet.</li>
          )}
        </ul>
      </div>

      <div>
        <span className="label">Games here by other players</span>
        {others.length ? (
          <ul className="people-list">
            {others.map((g) => (
              <li key={g.id} style={{ flexDirection: 'column', alignItems: 'stretch' }}>
                <span style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                  <Link to={`/games/${g.id}`}>
                    {g.format}, {g.day} {g.time}
                  </Link>
                  <span className="muted">by {g.organizer?.name || g.hostName || 'a player'}</span>
                </span>
                {cancelling === g.id ? (
                  <form
                    className="people-actions"
                    onSubmit={async (e) => {
                      e.preventDefault()
                      const ok = await run(`cancel-${g.id}`, 'pioneer_cancel_game', { p_game: g.id, p_reason: reason.trim() }, reloadGames)
                      if (ok) {
                        setCancelling('')
                        setReason('')
                      }
                    }}
                  >
                    <label className="visually-hidden" htmlFor={`reason-${g.id}`}>
                      Reason for cancelling
                    </label>
                    <input
                      id={`reason-${g.id}`}
                      className="admin-input"
                      placeholder="Reason (the organizer and players see it)"
                      maxLength={200}
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                    />
                    <button type="submit" className="btn btn-danger btn-small" disabled={Boolean(busy) || reason.trim().length < 3}>
                      Cancel this game
                    </button>
                    <button type="button" className="btn btn-secondary btn-small" onClick={() => setCancelling('')}>
                      Keep it
                    </button>
                  </form>
                ) : (
                  <button
                    type="button"
                    className="btn btn-secondary btn-small btn-quiet-danger"
                    style={{ alignSelf: 'flex-start' }}
                    onClick={() => {
                      setCancelling(g.id)
                      setReason('')
                    }}
                  >
                    Cancel game
                  </button>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted" style={{ margin: 0 }}>
            No upcoming games by other players.
          </p>
        )}
      </div>
    </div>
  )
}

function ClaimSheet({ court, onClose, onSent }) {
  const [role, setRole] = useState('')
  const [years, setYears] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [sent, setSent] = useState(false)

  async function submit(e) {
    e.preventDefault()
    if (!role) return setError('Choose your role at the court.')
    const y = Number(years)
    if (years === '' || !Number.isInteger(y) || y < 0 || y > 60) return setError('Enter how many years you have played there, from 0 to 60.')
    if (note.trim().length < 10) return setError('Tell us a little more (at least 10 characters).')
    setBusy(true)
    setError('')
    const { error: err } = await supabase.rpc('claim_court', { p_court: court.id, p_role: role, p_years: y, p_note: note.trim() })
    setBusy(false)
    if (err) return setError(friendlyDbError(err, "Your claim didn't send. Try again."))
    setSent(true)
    onSent()
  }

  return (
    <Sheet title={`Lead ${court.name}`} onClose={onClose}>
      {sent ? (
        <>
          <p>Thanks. CourtLink reviews every claim and may email you to confirm. You'll be told when it's decided.</p>
          <button type="button" className="btn btn-primary" onClick={onClose}>
            Done
          </button>
        </>
      ) : (
        <form className="form" onSubmit={submit}>
          <p className="muted" style={{ margin: 0, fontSize: 14 }}>
            The pioneer approves members and can cancel games at this court. CourtLink checks every claim by hand.
          </p>
          <fieldset className="report-reasons">
            <legend className="label">Your role at the court</legend>
            {ROLES.map((r) => (
              <label key={r.key} className="check">
                <input type="radio" name="claim-role" value={r.key} checked={role === r.key} onChange={() => setRole(r.key)} />
                <span>{r.label}</span>
              </label>
            ))}
          </fieldset>
          <Field label="Years you've played there">
            {(p) => <input {...p} type="number" inputMode="numeric" min={0} max={60} value={years} onChange={(e) => setYears(e.target.value)} />}
          </Field>
          <Field label="How are you connected to this court, and how can we confirm it?">
            {(p) => <textarea {...p} rows={3} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />}
          </Field>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? 'Sending…' : 'Send claim'}
          </button>
        </form>
      )}
    </Sheet>
  )
}
