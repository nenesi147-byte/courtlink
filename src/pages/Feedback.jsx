import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { supabase } from '../lib/supabase.js'
import { useAuth } from '../lib/auth.jsx'
import { friendlyDbError } from '../lib/inbox.jsx'
import { APP_VERSION, browserName } from '../lib/errorLog.js'
import { CONTACT_EMAIL } from '../lib/site.js'
import { SlideChoice } from '../components/Controls.jsx'
import { Field, FormError } from '../components/Form.jsx'
import BackButton from '../components/BackButton.jsx'
import { useTitle } from '../lib/useTitle.js'

const KINDS = [
  { value: 'problem', label: 'A problem' },
  { value: 'idea', label: 'An idea' },
  { value: 'other', label: 'Something else' },
]

const ASK = {
  problem: { label: 'What went wrong?', help: 'Say what you were doing and what happened.' },
  idea: { label: "What's your idea?", help: 'Say what you want CourtLink to do and why it would help.' },
  other: { label: 'Your message', help: '' },
}

const MIN = 10
const MAX = 1000

// Where a player tells CourtLink about a problem or an idea. Admins read it under Review > Feedback.
// The desktop account menu passes the page the player came from, since that's often where the problem is.
export default function Feedback() {
  useTitle('Send feedback')
  const auth = useAuth()
  const from = useLocation().state?.from
  const cameFrom = typeof from === 'string' && from.startsWith('/') && from !== '/feedback' ? from : null
  const [kind, setKind] = useState('problem')
  const [message, setMessage] = useState('')
  const [fieldError, setFieldError] = useState('')
  const [formError, setFormError] = useState('')
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)
  const left = MAX - message.length

  async function submit(e) {
    e.preventDefault()
    if (busy) return
    setFormError('')
    if (message.trim().length < MIN) {
      setFieldError('Write a little more, so we can understand it.')
      return
    }
    setBusy(true)
    const { error } = await supabase.rpc('send_feedback', {
      p_kind: kind,
      p_message: message.trim(),
      p_page: cameFrom,
      p_browser: browserName(),
      p_version: APP_VERSION,
    })
    setBusy(false)
    if (error) {
      setFormError(friendlyDbError(error, "Your message didn't send. Try again."))
      return
    }
    setMessage('')
    setSent(true)
  }

  if (!auth.ready) return null

  return (
    <div className="page page-narrow">
      <BackButton esc={false} />
      <h1 className="page-title">Send feedback</h1>
      {!auth.user ? (
        <div className="card" style={{ gap: 10 }}>
          <p className="muted">Log in to tell us about a problem or an idea.</p>
          <Link className="btn btn-primary" to="/login?next=%2Ffeedback">
            Log in
          </Link>
          <p className="muted" style={{ margin: 0, fontSize: 14 }}>
            No account? Email <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
          </p>
        </div>
      ) : sent ? (
        <div className="card" style={{ gap: 12 }}>
          <p className="note-warm" role="status">
            Thanks. Your message was sent, and CourtLink's admins will read it.
          </p>
          <button type="button" className="btn btn-secondary" onClick={() => setSent(false)}>
            Send another message
          </button>
          <Link className="btn btn-secondary" to="/">
            Back to Explore
          </Link>
        </div>
      ) : (
        <form className="card form" onSubmit={submit} noValidate>
          <div className="field">
            <span className="label">What's it about?</span>
            <SlideChoice label="What's it about?" options={KINDS} value={kind} onPick={setKind} />
          </div>
          <Field label={ASK[kind].label} help={left <= 100 ? `${left} ${left === 1 ? 'character' : 'characters'} left.` : ASK[kind].help} error={fieldError}>
            {(p) => (
              <textarea
                {...p}
                rows={6}
                maxLength={MAX}
                value={message}
                onChange={(e) => {
                  setMessage(e.target.value)
                  setFieldError('')
                }}
              />
            )}
          </Field>
          <p className="muted" style={{ margin: 0, fontSize: 13 }}>
            CourtLink's admins read every message. They see your username and your browser type
            {cameFrom ? ', and the page you came from' : ''}. We can't reply to every message.
          </p>
          <p className="muted" style={{ margin: 0, fontSize: 13 }}>
            Is a player, game, court or chat breaking the rules? Use its Report button instead, so reviewers see exactly what you mean.
          </p>
          <FormError>{formError}</FormError>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? 'Sending…' : 'Send feedback'}
          </button>
        </form>
      )}
    </div>
  )
}
