import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../lib/auth.jsx'
import { Field, FormError } from '../components/Form.jsx'
import { useTitle } from '../lib/useTitle.js'

// Where the link in a password reset email lands. Opening the link signs the person in for this one purpose.
export default function ResetPassword() {
  useTitle('Choose a new password')
  const auth = useAuth()
  const [form, setForm] = useState({ next: '', again: '' })
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)

  if (!auth.ready) return <div className="page"><div className="skeleton" /></div>

  if (done) {
    return (
      <div className="page page-narrow">
        <h1 className="page-title">Password changed</h1>
        <p>Your new password is saved, and you're logged in.</p>
        <Link className="btn btn-primary" to="/profile" style={{ alignSelf: 'flex-start' }}>
          Go to your profile
        </Link>
      </div>
    )
  }

  if (!auth.user || !auth.recovering) {
    return (
      <div className="page page-narrow">
        <h1 className="page-title">Choose a new password</h1>
        {auth.user ? (
          <p>
            To change your password while you're logged in, go to <Link to="/settings">Settings</Link>.
          </p>
        ) : (
          <>
            <p>This reset link has expired or was already used. Each link works once, for an hour.</p>
            <Link className="btn btn-primary" to="/forgot-password" style={{ alignSelf: 'flex-start' }}>
              Send a new link
            </Link>
          </>
        )}
      </div>
    )
  }

  const set = (key) => (e) => {
    setForm((f) => ({ ...f, [key]: e.target.value }))
    setErrors((er) => ({ ...er, [key]: undefined }))
  }

  async function submit(e) {
    e.preventDefault()
    setFormError('')
    const next = {}
    if (form.next.length < 8) next.next = 'Use at least 8 characters.'
    if (form.again !== form.next) next.again = "The two passwords don't match."
    setErrors(next)
    if (Object.keys(next).length) return
    setBusy(true)
    try {
      await auth.setNewPassword(form.next)
      setDone(true)
    } catch (err) {
      setFormError(err.message)
    }
    setBusy(false)
  }

  return (
    <div className="page page-narrow">
      <h1 className="page-title">Choose a new password</h1>
      <p className="muted">For {auth.user.email}.</p>
      <form className="card form" onSubmit={submit} noValidate>
        <Field label="New password" help="At least 8 characters." error={errors.next}>
          {(p) => <input {...p} type="password" autoComplete="new-password" value={form.next} onChange={set('next')} />}
        </Field>
        <Field label="New password again" error={errors.again}>
          {(p) => <input {...p} type="password" autoComplete="new-password" value={form.again} onChange={set('again')} />}
        </Field>
        <FormError>{formError}</FormError>
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy ? 'Saving…' : 'Save new password'}
        </button>
      </form>
    </div>
  )
}
