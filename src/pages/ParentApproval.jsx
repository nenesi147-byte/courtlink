import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase.js'
import { friendlyDbError } from '../lib/inbox.jsx'
import { useTitle } from '../lib/useTitle.js'
import { CONTACT_EMAIL } from '../lib/site.js'

// The page a parent or guardian opens from the approval email.
// The link's secret sits after "#", so it never reaches any server log; it's cleared from the address once read.
function readToken() {
  const match = /(?:^#|&)token=([0-9a-f]{48})(?:&|$)/.exec(window.location.hash || '')
  return match ? match[1] : ''
}

export default function ParentApproval() {
  useTitle('Approve a player')
  const [token] = useState(readToken)
  const [info, setInfo] = useState(null)
  const [agree, setAgree] = useState(false)
  const [confirmDecline, setConfirmDecline] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState('')

  useEffect(() => {
    if (window.location.hash) window.history.replaceState(null, '', window.location.pathname)
    if (!token) {
      setInfo({ status: 'invalid' })
      return
    }
    supabase.rpc('parent_approval_info', { p_token: token }).then(({ data, error: e }) => {
      setInfo(e ? { status: 'error' } : data)
    })
  }, [token])

  async function decide(approve) {
    setBusy(true)
    setError('')
    const { data, error: e } = await supabase.rpc('decide_parent_approval', { p_token: token, p_approve: approve })
    setBusy(false)
    if (e) {
      setError(friendlyDbError(e, "That didn't go through. Try again."))
      return
    }
    setResult(data?.status || '')
  }

  if (!info) return <div className="page page-narrow"><div className="skeleton" /></div>
  const name = info.teen_name || 'This player'

  if (result === 'approved') {
    return (
      <div className="page page-narrow">
        <h1 className="page-title">Thank you</h1>
        <p>{name}'s account is approved. They can now ask to join games open to players aged 13 and over.</p>
        <p className="muted">They can delete their account at any time from Settings in CourtLink.</p>
      </div>
    )
  }
  if (result === 'declined') {
    return (
      <div className="page page-narrow">
        <h1 className="page-title">Account deleted</h1>
        <p>You declined, so {name}'s CourtLink account and everything in it has been deleted.</p>
      </div>
    )
  }

  if (info.status !== 'pending') {
    const messages = {
      invalid: "This link doesn't work. It may have been replaced by a newer email, or already used. If the player still needs approval, they can send a new link from their CourtLink profile.",
      expired: `This link has expired. ${name} can send a new one from their CourtLink profile.`,
      done: `${name}'s account has already been dealt with. There's nothing else to do.`,
      error: "We couldn't check this link. Check your connection and refresh the page.",
    }
    return (
      <div className="page page-narrow">
        <h1 className="page-title">Approve a player</h1>
        <p>{messages[info.status] || messages.invalid}</p>
        <Link to="/">Go to CourtLink</Link>
      </div>
    )
  }

  return (
    <div className="page page-narrow">
      <h1 className="page-title">
        {name}, age {info.age}, wants to join CourtLink
      </h1>
      <p>
        {name} gave this email as their parent or guardian. Players under 18 need a parent or guardian's approval before they can ask to join games.
      </p>

      <div className="card" style={{ gap: 8 }}>
        <h2 className="form-section">What CourtLink is</h2>
        <p style={{ margin: 0 }}>
          A free website for finding basketball courts and pickup games. Players post games at public courts, and others ask to join. CourtLink doesn't handle
          money.
        </p>
      </div>

      <div className="card" style={{ gap: 8 }}>
        <h2 className="form-section">What {name} can do</h2>
        <ul className="rules">
          <li>Browse courts and games.</li>
          <li>Ask to join games marked "Open to 13 and over", with a short note. Games for adults only are hidden from them.</li>
          <li>They can't organize games or add courts.</li>
          <li>Private chats with adults are turned off. Organizers only see their username and note.</li>
          <li>
            They can message other players under 18, in text only. Those chats aren't private from CourtLink: its reviewers can read one when someone reports
            it.
          </li>
          <li>Games happen at public courts. CourtLink never shows anyone's home.</li>
        </ul>
      </div>

      <div className="card" style={{ gap: 8 }}>
        <h2 className="form-section">What CourtLink keeps about {name}</h2>
        <ul className="rules">
          <li>Their username and the positions they play. Other players can see these. We suggest a username that doesn't include their real name.</li>
          <li>Their date of birth, their email and your email. Only CourtLink uses these, to apply the age rules and to ask for your approval.</li>
          <li>
            A profile photo, if they add one. Only they, other approved players under 18 and the pioneers of a court they join can see it. Pioneers are the
            adults who lead a court's community on CourtLink.
          </li>
          <li>Messages they send to other players under 18. CourtLink's reviewers read these only when a chat is reported.</li>
          <li>A home area, if they add one. Only they can see it.</li>
          <li>CourtLink never asks for their live location or phone number.</li>
        </ul>
        <p className="muted" style={{ margin: 0, fontSize: 14 }}>
          They can delete the account at any time from Settings, which removes all of this.
        </p>
      </div>

      <div className="card form">
        <label className="check">
          <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
          <span>
            I am {name}'s parent or legal guardian, and I agree to them using CourtLink as described above.
          </span>
        </label>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <button type="button" className="btn btn-primary" disabled={!agree || busy} onClick={() => decide(true)}>
          {busy ? 'Saving…' : `Approve ${name}'s account`}
        </button>
        {confirmDecline ? (
          <div className="note-warm" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <span>Decline and delete {name}'s account? This can't be undone.</span>
            <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => decide(false)}>
              Yes, decline and delete
            </button>
            <button type="button" className="btn-text" style={{ alignSelf: 'flex-start', padding: 0 }} onClick={() => setConfirmDecline(false)}>
              Keep it for now
            </button>
          </div>
        ) : (
          <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => setConfirmDecline(true)}>
            Decline
          </button>
        )}
      </div>
      <p className="muted" style={{ fontSize: 14 }}>
        If you don't know {name}, you can close this page. The account stays locked, and the link stops working after it expires.
      </p>
      <p className="muted" style={{ fontSize: 14 }}>
        Read the full <Link to="/privacy">privacy notice</Link> and <Link to="/terms">terms of use</Link>. Questions, or want the account
        deleted later? Email <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
      </p>
    </div>
  )
}
