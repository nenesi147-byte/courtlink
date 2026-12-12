import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../lib/auth.jsx'
import { Field, FormError } from '../components/Form.jsx'
import BackButton from '../components/BackButton.jsx'
import { useTitle } from '../lib/useTitle.js'

// Asks for an email and sends a link for setting a new password.
// The answer is the same whether or not the email has an account, so nobody can use this to check who has one.
export default function ForgotPassword() {
  useTitle('Reset your password')
  const auth = useAuth()
  const [email, setEmail] = useState(auth.user?.email || '')
  const [sentTo, setSentTo] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e) {
    e.preventDefault()
    setError('')
    const value = email.trim()
    if (!/^\S+@\S+\.\S+$/.test(value)) {
      setError('Enter the email you signed up with.')
      return
    }
    setBusy(true)
    try {
      await auth.sendPasswordReset(value)
      setSentTo(value)
    } catch (err) {
      setError(err.message)
    }
    setBusy(false)
  }

  if (sentTo) {
    return (
      <div className="page page-narrow">
        <h1 className="page-title">Check your email</h1>
        <p>
          If an account uses <strong>{sentTo}</strong>, we sent it a link to set a new password. The link works once and expires after an hour.
        </p>
        <p className="muted">It can take a few minutes. If you don't see it, check your spam or junk folder.</p>
        <button type="button" className="btn btn-secondary" style={{ alignSelf: 'flex-start' }} onClick={() => setSentTo('')}>
          Use a different email
        </button>
        <Link to="/login">Back to log in</Link>
      </div>
    )
  }

  return (
    <div className="page page-narrow">
      <BackButton esc={false} />
      <h1 className="page-title">Reset your password</h1>
      <p className="muted">Enter the email you signed up with. We'll send you a link to choose a new password.</p>
      <form className="card form" onSubmit={submit} noValidate>
        <Field label="Email">
          {(p) => <input {...p} type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />}
        </Field>
        <FormError>{error}</FormError>
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy ? 'Sending…' : 'Send reset link'}
        </button>
      </form>
    </div>
  )
}
