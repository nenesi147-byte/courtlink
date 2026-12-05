import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase.js'
import { friendlyDbError } from '../lib/inbox.jsx'
import { Chip } from './Controls.jsx'

const ROLE_LABEL = { started: 'Started the regular run', coach: 'Coach', owner: 'Owner', staff: 'Works there', other: 'Something else' }

function when(at) {
  return new Date(at).toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })
}

// Claims to lead a court. Admins check them by hand, often by emailing the claimant.
export function ClaimsTab() {
  const [status, setStatus] = useState('open')
  const [state, setState] = useState({ loading: true, claims: [], error: '' })

  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc('admin_claims', { p_status: status })
    setState({ loading: false, claims: Array.isArray(data) ? data : [], error: error ? "Claims didn't load. Try again." : '' })
  }, [status])

  useEffect(() => {
    load()
  }, [load])

  return (
    <>
      <div className="chip-row">
        <Chip on={status === 'open'} onClick={() => setStatus('open')}>
          Waiting
        </Chip>
        <Chip on={status === 'all'} onClick={() => setStatus('all')}>
          All
        </Chip>
      </div>
      {state.error && <p className="form-error">{state.error}</p>}
      {state.loading ? (
        <div className="skeleton" />
      ) : state.claims.length === 0 ? (
        <p className="muted">{status === 'open' ? 'No claims waiting.' : 'No claims yet.'}</p>
      ) : (
        state.claims.map((c) => <ClaimCard key={c.id} claim={c} onChange={load} />)
      )}
    </>
  )
}

function ClaimCard({ claim: c, onChange }) {
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function decide(approve) {
    setBusy(true)
    setError('')
    const { error: err } = await supabase.rpc('admin_decide_claim', { p_claim: c.id, p_approve: approve, p_note: note.trim() || null })
    setBusy(false)
    if (err) setError(friendlyDbError(err, "That didn't go through. Try again."))
    else onChange()
  }

  return (
    <article className="card admin-report" aria-label={`Claim for ${c.court}`}>
      <div className="admin-report-head">
        <strong>
          <Link to={`/courts/${c.court_id}`}>{c.court}</Link>
        </strong>
        {c.area && <span className="muted">{c.area}</span>}
        <span className="muted">{when(c.created_at)}</span>
        {c.status !== 'open' && <span className="pill">{c.status === 'approved' ? 'Approved' : 'Declined'}</span>}
      </div>
      <p style={{ margin: 0 }}>
        <Link to={`/players/${c.claimant_id}`}>{c.claimant || 'A player'}</Link> · {ROLE_LABEL[c.role]} · {c.years}{' '}
        {c.years === 1 ? 'year' : 'years'} there
      </p>
      <p style={{ margin: 0 }}>“{c.note}”</p>
      {c.claimant_email && (
        <p className="muted" style={{ margin: 0 }}>
          To confirm, email <a href={`mailto:${c.claimant_email}`}>{c.claimant_email}</a>
        </p>
      )}
      {c.current_pioneer && <p className="muted" style={{ margin: 0 }}>Approving replaces the current pioneer, {c.current_pioneer}.</p>}
      {c.admin_note && <p className="muted" style={{ margin: 0 }}>Note: {c.admin_note}</p>}
      {c.status === 'open' && (
        <>
          <label className="visually-hidden" htmlFor={`claim-note-${c.id}`}>
            Note for this claim
          </label>
          <input id={`claim-note-${c.id}`} className="admin-input" placeholder="Note (optional, only admins see it)" maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
          <div className="admin-actions">
            <button type="button" className="btn btn-primary" disabled={busy} onClick={() => decide(true)}>
              Approve {c.claimant}
            </button>
            <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => decide(false)}>
              Decline
            </button>
          </div>
        </>
      )}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
    </article>
  )
}

// Courts that have a pioneer. An admin can take the role away, for example if it's misused.
export function PioneersTab() {
  const [state, setState] = useState({ loading: true, rows: [], error: '' })
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc('admin_pioneers')
    setState({ loading: false, rows: Array.isArray(data) ? data : [], error: error ? "Pioneers didn't load. Try again." : '' })
  }, [])

  useEffect(() => {
    load()
  }, [load])

  async function remove(courtId) {
    setBusy(true)
    const { error } = await supabase.rpc('admin_remove_pioneer', { p_court: courtId })
    setBusy(false)
    setConfirm('')
    if (error) setState((s) => ({ ...s, error: friendlyDbError(error, "That didn't go through. Try again.") }))
    else load()
  }

  if (state.loading) return <div className="skeleton" />
  return (
    <>
      {state.error && <p className="form-error">{state.error}</p>}
      {state.rows.length === 0 ? (
        <p className="muted">No court has a pioneer yet.</p>
      ) : (
        <ul className="people-list card">
          {state.rows.map((r) => (
            <li key={r.court_id}>
              <span>
                <Link to={`/courts/${r.court_id}`}>{r.court}</Link>: <Link to={`/players/${r.pioneer_id}`}>{r.pioneer}</Link>
                <span className="muted">
                  {' '}
                  · {r.members} {r.members === 1 ? 'member' : 'members'}
                </span>
              </span>
              {confirm === r.court_id ? (
                <span className="people-actions">
                  <button type="button" className="btn btn-danger btn-small" disabled={busy} onClick={() => remove(r.court_id)}>
                    Yes, remove {r.pioneer}
                  </button>
                  <button type="button" className="btn btn-secondary btn-small" onClick={() => setConfirm('')}>
                    Keep
                  </button>
                </span>
              ) : (
                <button type="button" className="btn btn-secondary btn-small btn-quiet-danger" onClick={() => setConfirm(r.court_id)}>
                  Remove as pioneer
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
