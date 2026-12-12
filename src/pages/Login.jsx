import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { friendlyAuthError, useAuth } from '../lib/auth.jsx'
import { Field, FormError } from '../components/Form.jsx'
import { useTitle } from '../lib/useTitle.js'
import Credit from '../components/Credit.jsx'
import GoogleButton from '../components/GoogleButton.jsx'

// Only allow going back to a page on this site after logging in.
export function safeNext(params) {
  const next = params.get('next') || ''
  return next.startsWith('/') && !next.startsWith('//') ? next : '/profile'
}

export default function Login() {
  useTitle('Log in')
  const auth = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const next = safeNext(params)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [unconfirmed, setUnconfirmed] = useState(false)
  // The email and password didn't match. Most often the person joined with Google and has no CourtLink password.
  const [wrong, setWrong] = useState(false)
  const [resent, setResent] = useState('')

  useEffect(() => {
    if (auth.user) navigate(next, { replace: true })
  }, [auth.user, navigate, next])

  async function submit(e) {
    e.preventDefault()
    setError('')
    if (!email.trim() || !password) {
      setError('Enter your email and password.')
      return
    }
    setBusy(true)
    setUnconfirmed(false)
    setWrong(false)
    setResent('')
    try {
      await auth.signIn(email.trim(), password)
    } catch (err) {
      setUnconfirmed(/email not confirmed|email_not_confirmed/i.test(String(err?.message || err?.code || '')))
      setWrong(/invalid login credentials|invalid_credentials/i.test(String(err?.message || err?.code || '')))
      setError(friendlyAuthError(err))
      setBusy(false)
    }
  }

  async function resend() {
    setResent('Sending…')
    try {
      await auth.resendConfirmation(email.trim())
      setResent(`We sent a new confirmation email to ${email.trim()}. Check your spam folder too.`)
    } catch (err) {
      setResent(err.message)
    }
  }

  return (
    <div className="page page-narrow">
      <h1 className="page-title">Log in</h1>
      <GoogleButton />
      <form className="card form" onSubmit={submit} noValidate>
        <Field label="Email">
          {(p) => <input {...p} type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />}
        </Field>
        <Field label="Password">
          {(p) => <input {...p} type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />}
        </Field>
        <FormError>{error}</FormError>
        {wrong && (
          <p className="field-help" style={{ margin: 0 }}>
            If you joined with Google, you don't have a CourtLink password. Tap <strong>Continue with Google</strong> above instead. Your Google password
            won't work here. Otherwise check the email address, or use “Forgot your password?” below.
          </p>
        )}
        {unconfirmed && (
          <button type="button" className="btn btn-secondary" onClick={resend} disabled={resent === 'Sending…'}>
            Send the confirmation email again
          </button>
        )}
        {resent && (
          <p className="muted" role="status" style={{ margin: 0 }}>
            {resent}
          </p>
        )}
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy ? 'Logging in…' : 'Log in'}
        </button>
        <Link to="/forgot-password" style={{ alignSelf: 'flex-start', fontSize: 14 }}>
          Forgot your password?
        </Link>
      </form>
      <p className="muted">
        New to CourtLink? <Link to={`/signup?next=${encodeURIComponent(next)}`}>Create a free account</Link>
      </p>
      <Credit />
    </div>
  )
}
