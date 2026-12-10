// Holding a report for the authorities. When a report shows content that looks illegal, an admin holds
// it: the account is suspended, the reported material is kept from every clean up, and the database
// drafts a report to the constituted authority of the country involved (`admin_hold_report`). The draft
// is only a draft. An admin reads it, signs it with their name and sends it (`admin_send_referral`),
// or releases the hold if it was a mistake (`admin_release_referral`).
import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase.js'
import { friendlyDbError } from '../lib/inbox.jsx'
import { Sheet, SlideChoice } from './Controls.jsx'

const PLACEHOLDERS = ['[Your full name]', '[Name of the constituted authority]']
const EMAIL = /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i

function day(at) {
  return new Date(at).toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })
}

// The button that starts a hold, with a sheet that says what it does first. `people` are the players a
// chat report could be about; other reports are about one account already.
export function HoldButton({ report, people = [], disabled, onHeld }) {
  const [asking, setAsking] = useState(false)
  const [who, setWho] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const isChat = report.target_kind === 'chat'
  const isCourt = report.target_kind === 'court'

  async function hold() {
    setBusy(true)
    setError('')
    const { error: err } = await supabase.rpc('admin_hold_report', { p_report: report.id, p_player: isChat ? who : null })
    setBusy(false)
    if (err) return setError(friendlyDbError(err, "That didn't go through. Try again."))
    setAsking(false)
    await onHeld()
  }

  return (
    <>
      <button type="button" className="btn btn-secondary btn-quiet-danger" disabled={disabled} onClick={() => setAsking(true)}>
        Hold for the authorities
      </button>
      {asking && (
        <Sheet title="Hold for the authorities" onClose={() => setAsking(false)}>
          <p style={{ margin: 0 }}>Use this when a report shows something you believe is against the law, such as an illegal image.</p>
          <ul className="hold-list">
            <li>{isCourt ? 'The court’s photos are kept safe, even if they’re taken off the listing.' : 'The account is suspended straight away.'}</li>
            <li>What was reported is kept safe. Nobody can delete it and no clean up removes it.</li>
            <li>A report to the constituted authority is drafted for you.</li>
          </ul>
          <p style={{ margin: 0 }}>
            <strong>Nothing is sent yet.</strong> You read the draft, add your name, and then send it.
          </p>
          {isChat && (
            <div className="filter-group">
              <span className="label">Who is this about?</span>
              <SlideChoice label="Who is this about?" options={people.filter((x) => x.id).map((x) => ({ value: x.id, label: x.name || 'Former player' }))} value={who} onPick={setWho} />
            </div>
          )}
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <div className="admin-actions">
            <button type="button" className="btn btn-danger" disabled={busy || (isChat && !who)} onClick={hold}>
              {busy ? 'Working…' : 'Hold this report'}
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => setAsking(false)}>
              Cancel
            </button>
          </div>
        </Sheet>
      )}
    </>
  )
}

// A held report: the draft to review and send, or what was sent and whether it went out.
export function HoldPanel({ report, onChange }) {
  const f = report.referral
  const [to, setTo] = useState(f.recipient || '')
  const [letter, setLetter] = useState(f.letter || '')
  const [busy, setBusy] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState('')
  const [note, setNote] = useState('')
  const [delivery, setDelivery] = useState(f.sent_at ? (f.delivered_at ? 'delivered' : 'sending') : 'not_sent')
  const sent = Boolean(f.sent_at)
  const waiting = sent && !f.delivered_at

  // After sending, ask whether the email went out, a few times. A send that failed reopens the draft.
  useEffect(() => {
    if (!waiting) return
    let stop = false
    let tries = 0
    let timer
    async function check() {
      const { data, error: err } = await supabase.rpc('admin_referral_delivery', { p_report: report.id })
      if (stop) return
      tries += 1
      if (err) return
      setDelivery(data)
      if (data === 'failed') onChange()
      else if (data === 'sending' && tries < 15) timer = setTimeout(check, 4000)
    }
    timer = setTimeout(check, 1500)
    return () => {
      stop = true
      clearTimeout(timer)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [waiting, report.id])

  async function run(name, call, after) {
    setBusy(name)
    setError('')
    setNote('')
    const { error: err } = await call()
    setBusy('')
    setConfirm('')
    if (err) return setError(friendlyDbError(err, "That didn't go through. Try again."))
    if (after) setNote(after)
    await onChange()
  }

  // Sends, then waits to hear whether the email went out before the report leaves the open list. A send
  // that failed comes back as a draft with the reason.
  async function send() {
    setBusy('send')
    setError('')
    const { error: err } = await supabase.rpc('admin_send_referral', { p_report: report.id, p_recipient: to.trim(), p_letter: letter })
    if (err) {
      setBusy('')
      setConfirm('')
      return setError(friendlyDbError(err, "That didn't go through. Try again."))
    }
    let state = 'sending'
    for (let i = 0; i < 12 && state === 'sending'; i += 1) {
      await new Promise((done) => setTimeout(done, i === 0 ? 1200 : 3000))
      const { data } = await supabase.rpc('admin_referral_delivery', { p_report: report.id })
      if (data) state = data
    }
    setBusy('')
    setConfirm('')
    await onChange()
  }

  if (sent) {
    return (
      <section className="hold-panel" aria-label="Report to the authorities">
        <strong>Reported to the authorities · {f.reference}</strong>
        <p style={{ margin: 0 }}>
          Sent to {f.sent_to} on {day(f.sent_at)}
          {f.sent_by ? ` by ${f.sent_by}` : ''}. A copy went to the CourtLink support inbox.
        </p>
        <p className="muted" style={{ margin: 0 }} role="status">
          {delivery === 'delivered' ? 'The email went out.' : delivery === 'failed' ? 'The email didn’t go out.' : 'Checking that the email went out…'}
        </p>
        <p className="muted" style={{ margin: 0 }}>
          {f.material_deleted_at
            ? `The kept copy of what was reported was deleted on ${day(f.material_deleted_at)}, 30 days after this report was sent.`
            : `What was reported is kept for the authorities until ${day(f.material_until)}, then deleted. If they reply, the answer comes to the support inbox. Hand over what they ask for before that date.`}
        </p>
        <details>
          <summary>What was sent</summary>
          <pre className="hold-letter-sent">{f.sent_letter}</pre>
        </details>
      </section>
    )
  }

  const missing = PLACEHOLDERS.filter((p) => letter.includes(p))
  const ready = EMAIL.test(to.trim()) && missing.length === 0 && letter.trim().length >= 200
  const changed = to.trim() !== (f.recipient || '') || letter !== f.letter

  return (
    <section className="hold-panel" aria-label="Report to the authorities">
      <strong>Held for the authorities · {f.reference}</strong>
      <p style={{ margin: 0 }}>
        {f.subject_name ? `${f.subject_name} is suspended. ` : ''}What was reported is being kept. Held on {day(f.held_at)}
        {f.held_by ? ` by ${f.held_by}` : ''}.
      </p>
      <p style={{ margin: 0 }}>
        {f.authority
          ? `This draft is addressed to the ${f.authority}${f.country ? `, the authority CourtLink writes to in ${f.country}` : ''}.`
          : `CourtLink has no saved contact for ${f.country || 'this player’s country'}. Find the police or other constituted authority there, then put its name in the draft and its email address below.`}{' '}
        <strong>Read every line before you send it.</strong> You can change anything.
      </p>
      {f.send_error && (
        <p className="form-error" role="alert">
          {f.send_error}
        </p>
      )}
      <label className="label" htmlFor={`hold-to-${report.id}`}>
        Send to
      </label>
      <input
        id={`hold-to-${report.id}`}
        className="admin-input"
        type="email"
        inputMode="email"
        autoComplete="off"
        placeholder="Email address of the authority"
        maxLength={120}
        value={to}
        onChange={(e) => setTo(e.target.value)}
      />
      <label className="label" htmlFor={`hold-letter-${report.id}`}>
        The report
      </label>
      <textarea id={`hold-letter-${report.id}`} className="admin-input hold-letter" rows={18} maxLength={8000} value={letter} onChange={(e) => setLetter(e.target.value)} />
      {missing.length > 0 && (
        <p className="muted" style={{ margin: 0 }}>
          Before you can send: replace {missing.join(' and ')} in the report.
        </p>
      )}
      <div className="admin-actions">
        {confirm === 'send' ? (
          <>
            <button
              type="button"
              className="btn btn-danger"
              disabled={Boolean(busy)}
              onClick={send}
            >
              {busy === 'send' ? 'Sending…' : `Yes, send it to ${to.trim()}`}
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => setConfirm('')}>
              Not yet
            </button>
          </>
        ) : (
          <button type="button" className="btn btn-primary" disabled={!ready || Boolean(busy)} onClick={() => setConfirm('send')}>
            Send to the authority
          </button>
        )}
        <button
          type="button"
          className="btn btn-secondary"
          disabled={!changed || Boolean(busy)}
          onClick={() => run('save', () => supabase.rpc('admin_save_referral', { p_report: report.id, p_recipient: to.trim(), p_letter: letter }), 'Draft saved.')}
        >
          {busy === 'save' ? 'Saving…' : 'Save draft'}
        </button>
        {confirm === 'release' ? (
          <>
            <button type="button" className="btn btn-danger" disabled={Boolean(busy)} onClick={() => run('release', () => supabase.rpc('admin_release_referral', { p_report: report.id }))}>
              {busy === 'release' ? 'Working…' : 'Yes, release the hold'}
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => setConfirm('')}>
              Keep it
            </button>
          </>
        ) : (
          <button type="button" className="btn btn-secondary btn-quiet-danger" disabled={Boolean(busy)} onClick={() => setConfirm('release')}>
            Release hold
          </button>
        )}
      </div>
      {confirm === 'release' && (
        <p className="muted" style={{ margin: 0 }}>
          Releasing throws the draft away and lets the usual clean up apply again. The account stays suspended until you unsuspend it.
        </p>
      )}
      {note && (
        <p className="muted" style={{ margin: 0 }} role="status">
          {note}
        </p>
      )}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
    </section>
  )
}

// Reported photos stay blurred until an admin chooses to look, so nobody is shown one without warning.
export function Veiled({ children, label = 'Show photo' }) {
  const [shown, setShown] = useState(false)
  if (shown) return children
  return (
    <span className="veiled">
      <span className="veiled-inner" aria-hidden="true" inert>
        {children}
      </span>
      <button type="button" className="veiled-show" onClick={() => setShown(true)}>
        {label}
      </button>
    </span>
  )
}
