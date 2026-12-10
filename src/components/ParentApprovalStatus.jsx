import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase.js'
import { friendlyDbError } from '../lib/inbox.jsx'
import { Field } from './Form.jsx'

const when = (iso) =>
  iso ? new Date(iso).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : ''

// For a teen whose account is waiting: who was asked, when, what the parent has to do, and ways to ask
// again or fix the address. CourtLink reminds the parent once by email, two days after the first one.
export default function ParentApprovalStatus() {
  const [info, setInfo] = useState(null)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [changing, setChanging] = useState(false)
  const [email, setEmail] = useState('')

  const load = useCallback(async () => {
    const { data, error: e } = await supabase.rpc('my_parent_approval')
    if (!e) setInfo(data || {})
  }, [])

  useEffect(() => {
    load()
  }, [load])

  async function run(fn, args, done) {
    setBusy(true)
    setNote('')
    setError('')
    const { data, error: e } = await supabase.rpc(fn, args)
    setBusy(false)
    if (e) {
      setError(friendlyDbError(e, "The email didn't send. Try again."))
      return
    }
    setInfo(data || {})
    setNote(done)
    setChanging(false)
  }

  if (!info) return <div className="skeleton" style={{ height: 120 }} />

  return (
    <div className="card" style={{ gap: 10 }} aria-live="polite">
      <span className="label">Waiting for a parent or guardian</span>
      <p style={{ margin: 0 }}>
        Your account unlocks once a parent or guardian approves it. Until then you can browse games and courts.
      </p>
      {info.sent_at ? (
        <>
          <p style={{ margin: 0 }}>
            We emailed <strong>{info.parent_email}</strong> on {when(info.sent_at)}. Here's what they need to do:
          </p>
          <ol className="parent-steps">
            <li>Open the email from CourtLink. If it isn't in their inbox, it may be in Spam or Promotions.</li>
            <li>Tap “Review and approve” in that email.</li>
            <li>Read what CourtLink keeps about you, then approve or decline.</li>
          </ol>
          <p className="muted" style={{ margin: 0, fontSize: 14 }}>
            The link works until {when(info.expires_at)}.{' '}
            {info.reminded_at
              ? `We sent them one reminder on ${when(info.reminded_at)}. We won't email them again unless you send a new link.`
              : info.reminder_due && new Date(info.reminder_due) < new Date(info.expires_at)
                ? `If they haven't answered by ${when(info.reminder_due)}, we'll send them one reminder.`
                : ''}
          </p>
        </>
      ) : (
        <p style={{ margin: 0 }}>We haven't emailed {info.parent_email ? <strong>{info.parent_email}</strong> : 'your parent'} yet.</p>
      )}
      {note && (
        <p className="note-dashed" role="status" style={{ margin: 0 }}>
          {note}
        </p>
      )}
      {error && (
        <p className="form-error" role="alert" style={{ margin: 0 }}>
          {error}
        </p>
      )}
      {changing ? (
        <form
          className="form"
          onSubmit={(e) => {
            e.preventDefault()
            if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(email.trim())) {
              setError('Enter a valid email address.')
              return
            }
            run('change_parent_email', { p_email: email.trim() }, `We emailed ${email.trim()}.`)
          }}
          noValidate
        >
          <Field label="Parent or guardian's email">
            {(p) => <input {...p} type="email" autoComplete="off" maxLength={120} value={email} onChange={(e) => setEmail(e.target.value)} />}
          </Field>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? 'Sending…' : 'Save and send'}
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => setChanging(false)} disabled={busy}>
            Cancel
          </button>
        </form>
      ) : (
        <div className="field-row stack-phone">
          <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => run('resend_parent_link', {}, 'We sent the email again.')}>
            {busy ? 'Sending…' : 'Send the email again'}
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            disabled={busy}
            onClick={() => {
              setEmail('')
              setError('')
              setChanging(true)
            }}
          >
            Use a different email
          </button>
        </div>
      )}
    </div>
  )
}
