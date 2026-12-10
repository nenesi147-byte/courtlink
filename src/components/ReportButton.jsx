import { useState } from 'react'
import { supabase } from '../lib/supabase.js'
import { useAuth } from '../lib/auth.jsx'
import { friendlyDbError } from '../lib/inbox.jsx'
import { REPORT_REASONS } from '../lib/reports.js'
import { Sheet } from './Controls.jsx'
import { Field } from './Form.jsx'

const WHAT = { player: 'this player', game: 'this game', court: 'this court', chat: 'this chat', review: 'this review' }

// Lets a signed in player report a player, game, court, review or chat to CourtLink's reviewers.
// label and describe: shorter button words, and what a screen reader says, where several sit on one page.
// Chats are end to end encrypted, so a chat report carries the keys to a few recent messages
// (evidence() works them out in this browser). Reviewers can open those and nothing else.
// readable: a teen chat, which isn't encrypted, so reviewers can read the whole chat once it's reported.
export default function ReportButton({ kind, targetId, compact = false, evidence = null, readable = false, otherName = '', label = '', describe = '' }) {
  const auth = useAuth()
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [details, setDetails] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [sent, setSent] = useState(false)

  if (!auth.user) return null

  function close() {
    setOpen(false)
    setError('')
  }

  async function submit(e) {
    e.preventDefault()
    if (!reason) {
      setError('Choose a reason.')
      return
    }
    setBusy(true)
    setError('')
    let shared = null
    if (evidence) {
      try {
        shared = await evidence()
      } catch {
        shared = null
      }
    }
    const { error: err } = await supabase.rpc('file_report', {
      p_kind: kind,
      p_target: String(targetId),
      p_reason: reason,
      p_details: details.trim() || null,
      p_evidence: shared?.length ? shared : null,
    })
    setBusy(false)
    if (err) {
      setError(friendlyDbError(err, "Your report didn't send. Try again."))
      return
    }
    setSent(true)
    setOpen(false)
  }

  if (sent) {
    return (
      <p className="note-dashed report-sent" role="status">
        Thanks. Your report was sent, and CourtLink will review it. The person you reported isn't told who reported them.
      </p>
    )
  }

  return (
    <>
      <button type="button" className={compact ? 'btn btn-secondary btn-small btn-quiet-danger' : 'btn-text report-link'} aria-label={describe || undefined} onClick={() => setOpen(true)}>
        {label || `Report ${WHAT[kind]}`}
      </button>
      {open && (
        <Sheet title={`Report ${WHAT[kind]}`} onClose={close}>
          <form className="form" onSubmit={submit}>
            <fieldset className="report-reasons">
              <legend className="label">What's wrong?</legend>
              {REPORT_REASONS.map((r) => (
                <label key={r.key} className="check">
                  <input type="radio" name="report-reason" value={r.key} checked={reason === r.key} onChange={() => setReason(r.key)} />
                  <span>{r.label}</span>
                </label>
              ))}
            </fieldset>
            <Field label="More details (optional)">
              {(p) => <textarea {...p} rows={3} maxLength={500} value={details} onChange={(e) => setDetails(e.target.value)} />}
            </Field>
            <p className="muted" style={{ margin: 0, fontSize: 13 }}>
              {kind === 'chat' && readable
                ? "CourtLink's reviewers will be able to read this chat. "
                : kind === 'chat'
                ? `Your report includes the last ${otherName ? `5 messages ${otherName} sent` : '5 messages they sent'} in this chat, and your replies between them, so CourtLink's reviewers can read them. Nothing else in the chat is shared. `
                : "CourtLink's reviewers see your report. "}
              The person you report isn't told who sent it. If someone is in danger right now, contact local emergency services first.
            </p>
            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}
            <button type="submit" className="btn btn-primary" disabled={busy}>
              {busy ? 'Sending…' : 'Send report'}
            </button>
          </form>
        </Sheet>
      )}
    </>
  )
}
