import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase.js'
import { friendlyDbError } from '../lib/inbox.jsx'
import { SlideChoice } from './Controls.jsx'

const KIND = { problem: 'Problem', idea: 'Idea', other: 'Message' }

function when(iso) {
  return new Date(iso).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
}

// What players sent from the Send feedback page, newest first. An admin marks a message done once it's
// dealt with. Messages go after a year, or when the player who sent them deletes their account.
export default function FeedbackTab() {
  const [status, setStatus] = useState('open')
  const [state, setState] = useState({ loading: true, items: [], error: '' })
  const [busy, setBusy] = useState(null)

  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc('admin_feedback', { p_status: status })
    setState({ loading: false, items: Array.isArray(data) ? data : [], error: error ? "Feedback didn't load. Try again." : '' })
  }, [status])

  useEffect(() => {
    load()
  }, [load])

  async function setDone(id, done) {
    setBusy(id)
    const { error } = await supabase.rpc('admin_close_feedback', { p_id: id, p_done: done })
    if (error) setState((s) => ({ ...s, error: friendlyDbError(error, "That didn't go through. Try again.") }))
    await load()
    setBusy(null)
  }

  return (
    <>
      <p className="muted" style={{ margin: 0, fontSize: 14 }}>
        Problems and ideas players sent from Send feedback. Mark a message done once you've dealt with it. Messages go after a year, or when the player
        deletes their account.
      </p>
      <SlideChoice
        label="Which messages"
        options={[
          { value: 'open', label: 'Open' },
          { value: 'all', label: 'All' },
        ]}
        value={status}
        onPick={setStatus}
      />
      {state.error && <p className="form-error">{state.error}</p>}
      {state.loading ? (
        <div className="skeleton" />
      ) : state.items.length === 0 ? (
        <p className="muted">{status === 'open' ? 'No open feedback.' : 'No feedback yet.'}</p>
      ) : (
        state.items.map((f) => (
          <article key={f.id} className="card admin-feedback" aria-label={`${KIND[f.kind] || 'Message'} from ${f.player_name || 'a player'}`}>
            <div className="admin-feedback-top">
              <span className={f.kind === 'problem' ? 'pill pill-warm' : 'pill'}>{KIND[f.kind] || 'Message'}</span>
              {f.status === 'done' && <span className="pill pill-closed">Done</span>}
            </div>
            <p className="admin-feedback-message">{f.message}</p>
            <p className="muted" style={{ margin: 0, fontSize: 14 }}>
              From {f.player_name ? <Link to={`/players/${f.player_id}`}>{f.player_name}</Link> : 'a player'} · {f.account_type === 'teen' ? 'Teen' : 'Adult'} ·{' '}
              {when(f.created_at)}
            </p>
            {(f.page || f.browser || f.version) && (
              <p className="muted" style={{ margin: 0, fontSize: 14 }}>
                {[f.page && `Came from ${f.page}`, f.browser, f.version && `version ${f.version}`].filter(Boolean).join(' · ')}
              </p>
            )}
            <button
              type="button"
              className="btn btn-secondary btn-small"
              style={{ alignSelf: 'flex-start' }}
              disabled={busy !== null}
              onClick={() => setDone(f.id, f.status !== 'done')}
            >
              {busy === f.id ? 'Working…' : f.status === 'done' ? 'Reopen' : 'Mark done'}
            </button>
          </article>
        ))
      )}
    </>
  )
}
