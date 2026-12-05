import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase.js'
import { APP_VERSION } from '../lib/errorLog.js'

function when(iso) {
  return new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
}

// Errors people hit on the site, newest first. The same error is counted on one row.
// Records go 30 days after the error was last seen.
export default function ErrorsTab() {
  const [state, setState] = useState({ loading: true, errors: [], error: '' })
  const [busy, setBusy] = useState('')
  const [confirmAll, setConfirmAll] = useState(false)

  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc('admin_errors')
    setState({ loading: false, errors: Array.isArray(data) ? data : [], error: error ? "Errors didn't load. Try again." : '' })
  }, [])

  useEffect(() => {
    load()
  }, [load])

  async function clear(id) {
    setBusy(id ?? 'all')
    const { error } = await supabase.rpc('admin_clear_errors', { p_id: id ?? null })
    setBusy('')
    setConfirmAll(false)
    if (error) return setState((s) => ({ ...s, error: "That didn't go through. Try again." }))
    await load()
  }

  if (state.loading) return <div className="skeleton" />
  return (
    <>
      <p className="muted" style={{ margin: 0, fontSize: 14 }}>
        When the site breaks for someone, it shows up here: the error, the page and the browser, with no names. Mark an error fixed once you've dealt with it.
        Records go after 30 days. This version of the site: {APP_VERSION}.
      </p>
      {state.error && <p className="form-error">{state.error}</p>}
      {state.errors.length === 0 ? (
        <p className="muted">No errors recorded.</p>
      ) : (
        <>
          {state.errors.map((e) => (
            <article key={e.id} className="card admin-error" aria-label="Error">
              <strong className="admin-error-message">{e.message}</strong>
              <p className="muted" style={{ margin: 0, fontSize: 14 }}>
                {e.count === 1 ? 'Once' : `${e.count} times`} · last {when(e.last_seen)}
                {e.count > 1 && ` · first ${when(e.first_seen)}`}
              </p>
              <p className="muted" style={{ margin: 0, fontSize: 14 }}>
                {[e.page, e.browser, e.signed_in ? 'Logged in' : 'Logged out', e.version && `version ${e.version}`].filter(Boolean).join(' · ')}
              </p>
              {e.stack && (
                <details>
                  <summary>Technical details</summary>
                  <pre className="admin-error-stack">{e.stack}</pre>
                </details>
              )}
              <button type="button" className="btn btn-secondary btn-small" style={{ alignSelf: 'flex-start' }} disabled={Boolean(busy)} onClick={() => clear(e.id)}>
                {busy === e.id ? 'Working…' : 'Mark fixed'}
              </button>
            </article>
          ))}
          {!confirmAll ? (
            <button type="button" className="btn btn-secondary btn-quiet-danger" style={{ alignSelf: 'flex-start' }} disabled={Boolean(busy)} onClick={() => setConfirmAll(true)}>
              Clear all errors
            </button>
          ) : (
            <div className="admin-actions">
              <button type="button" className="btn btn-danger" disabled={Boolean(busy)} onClick={() => clear(null)}>
                {busy === 'all' ? 'Working…' : 'Yes, clear all'}
              </button>
              <button type="button" className="btn btn-secondary" onClick={() => setConfirmAll(false)}>
                Cancel
              </button>
            </div>
          )}
        </>
      )}
    </>
  )
}
