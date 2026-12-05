import { useEffect, useId, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useAuth } from '../lib/auth.jsx'
import { TERMS_VERSION } from '../lib/site.js'

// Pages people can read before agreeing to new terms.
const OPEN_PAGES = ['/terms', '/privacy', '/rules', '/settings', '/parent-approval', '/reset-password']

// When the terms change, signed in players agree to the new version before they carry on.
export default function TermsGate() {
  const auth = useAuth()
  const { pathname } = useLocation()
  const [agree, setAgree] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const titleId = useId()
  const panel = useRef(null)

  const needed =
    Boolean(auth.user) && !auth.profileLoading && Boolean(auth.privateProfile) && auth.privateProfile.terms_version !== TERMS_VERSION
  const shown = needed && !OPEN_PAGES.includes(pathname)

  useEffect(() => {
    if (!shown) return
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    panel.current?.focus()
    return () => {
      document.body.style.overflow = previous
    }
  }, [shown])

  if (!shown) return null

  async function accept() {
    setBusy(true)
    setError('')
    try {
      await auth.acceptTerms()
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="sheet-scrim terms-gate">
      <div className="sheet" role="dialog" aria-modal="true" aria-labelledby={titleId} ref={panel} tabIndex={-1}>
        <h2 id={titleId} style={{ margin: 0, fontSize: 19 }}>
          CourtLink's terms have changed
        </h2>
        <p style={{ margin: 0 }}>
          Please read the updated <Link to="/terms">terms of use</Link> and <Link to="/privacy">privacy notice</Link>. You need to agree to
          them to keep using your account.
        </p>
        <label className="check">
          <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
          <span>I agree to the updated terms of use, and I've read the privacy notice.</span>
        </label>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <button type="button" className="btn btn-primary" disabled={!agree || busy} onClick={accept}>
          {busy ? 'Saving…' : 'Agree and continue'}
        </button>
        <p className="muted" style={{ margin: 0, fontSize: 14 }}>
          Don't agree? You can <Link to="/settings">delete your account</Link> from Settings at any time, or{' '}
          <button type="button" className="btn-text" style={{ padding: 0 }} onClick={() => auth.signOut()}>
            log out
          </button>
          .
        </p>
      </div>
    </div>
  )
}
