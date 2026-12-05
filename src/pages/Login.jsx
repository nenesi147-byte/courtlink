import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { friendlyAuthError, useAuth } from '../lib/auth.jsx'
import { Field, FormError } from '../components/Form.jsx'
import { useTitle } from '../lib/useTitle.js'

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
    try {
      await auth.signIn(email.trim(), password)
    } catch (err) {
      setError(friendlyAuthError(err))
      setBusy(false)
    }
  }

  return (
    <div className="page page-narrow">
      <h1 className="page-title">Log in</h1>
      <form className="card form" onSubmit={submit} noValidate>
        <Field label="Email">
          {(p) => <input {...p} type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />}
        </Field>
        <Field label="Password">
          {(p) => <input {...p} type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />}
        </Field>
        <FormError>{error}</FormError>
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy ? 'Logging in…' : 'Log in'}
        </button>
      </form>
      <p className="muted">
        New to CourtLink? <Link to={`/signup?next=${encodeURIComponent(next)}`}>Create a free account</Link>
      </p>
      <p className="muted" style={{ fontSize: 13 }}>
        Forgot your password? Password reset by email comes when CourtLink has its own email service.
      </p>
    </div>
  )
}
