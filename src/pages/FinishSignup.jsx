import { useEffect, useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { friendlyAuthError, useAuth } from '../lib/auth.jsx'
import { supabase } from '../lib/supabase.js'
import HomePlaceFields from '../components/HomePlaceFields.jsx'
import { ageFrom } from '../lib/dates.js'
import { Field, FormError } from '../components/Form.jsx'
import { useTitle } from '../lib/useTitle.js'

const todayISO = () => new Date().toISOString().slice(0, 10)

// After a first Google sign-in: the details Google doesn't give CourtLink.
export default function FinishSignup() {
  useTitle('Finish signing up')
  const auth = useAuth()
  const navigate = useNavigate()
  const googleName = auth.user?.user_metadata?.full_name || auth.user?.user_metadata?.name || ''
  const [form, setForm] = useState({ name: '', dob: '', parent: '', home: { country: '', region: '', city: '', area: '' }, terms: false })
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [busy, setBusy] = useState(false)
  const [removing, setRemoving] = useState(false)

  // Google sends people back with the sign-in details after a #. Once read, drop the leftover # from the address.
  useEffect(() => {
    if (window.location.href.endsWith('#')) window.history.replaceState(null, '', window.location.pathname + window.location.search)
  }, [auth.user])

  // Suggest "First L." from the Google name, like the email sign up asks for.
  useEffect(() => {
    if (!googleName) return
    const parts = googleName.trim().split(/\s+/)
    const suggested = parts.length > 1 ? `${parts[0]} ${parts[parts.length - 1][0]}.` : parts[0]
    setForm((f) => (f.name ? f : { ...f, name: suggested.slice(0, 40) }))
  }, [googleName])

  if (!auth.ready || (auth.user && auth.profileLoading)) return <div className="page page-narrow"><div className="skeleton" /></div>
  if (!auth.user) return <Navigate to="/login" replace />
  if (auth.profile && !busy) return <Navigate to="/" replace />

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }))
  const age = form.dob ? ageFrom(form.dob) : null
  const tooYoung = age !== null && age < 13
  const isTeen = age !== null && age >= 13 && age < 18
  const email = auth.user.email || ''

  function validate() {
    const e = {}
    if (!form.name.trim()) e.name = 'Enter the name other players will see.'
    if (!form.dob || age === null || age > 110 || form.dob > todayISO()) e.dob = 'Enter your date of birth.'
    else if (tooYoung) e.dob = 'CourtLink is for players aged 13 and over.'
    if (isTeen && !/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(form.parent.trim())) e.parent = "Enter your parent or guardian's email address."
    else if (isTeen && form.parent.trim().toLowerCase() === email.toLowerCase()) e.parent = "Use your parent or guardian's email, not your own."
    if (!form.terms) e.terms = 'You need to agree to the terms and community rules to join.'
    return e
  }

  async function submit(ev) {
    ev.preventDefault()
    setFormError('')
    const e = validate()
    setErrors(e)
    if (Object.keys(e).length) return
    setBusy(true)
    try {
      await auth.completeSignup({
        displayName: form.name.trim(),
        dateOfBirth: form.dob,
        parentContact: isTeen ? form.parent.trim() : '',
        homeRegion: form.home.region,
        homeCity: form.home.city,
        homeArea: form.home.area.trim(),
      })
      navigate('/profile/edit?welcome=1', { replace: true })
    } catch (err) {
      setFormError(friendlyAuthError(err))
      setBusy(false)
    }
  }

  // Someone who doesn't want to continue can remove the Google sign-in completely.
  async function removeSignIn() {
    setRemoving(true)
    const { error } = await supabase.rpc('delete_my_account')
    if (error) {
      setFormError("That didn't work. Try again.")
      setRemoving(false)
      return
    }
    await auth.signOut()
    navigate('/', { replace: true })
  }

  return (
    <div className="page page-narrow">
      <h1 className="page-title">Finish signing up</h1>
      <p className="muted" style={{ margin: 0 }}>
        You're signed in with Google as <strong>{email}</strong>. A few more details and you're in.
      </p>
      <form className="card form" onSubmit={submit} noValidate>
        <Field label="Name other players see" help="First name and last initial, like Kofi B. Players under 18 show their first name only." error={errors.name}>
          {(p) => <input {...p} autoComplete="nickname" maxLength={40} value={form.name} onChange={set('name')} />}
        </Field>
        <Field label="Date of birth" help="Only you can see this. It decides which games you can join." error={errors.dob}>
          {(p) => <input {...p} type="date" max={todayISO()} value={form.dob} onChange={set('dob')} />}
        </Field>

        {tooYoung && <p className="note-warm">CourtLink is for players aged 13 and over, so we can't create an account for you yet.</p>}

        {isTeen && (
          <>
            <p className="note-warm">
              Because you're under 18, a parent or guardian must approve your account before you can join games. Until then you can browse.
            </p>
            <Field
              label="Parent or guardian's email"
              help="We email them a link to approve your account as soon as you finish. It's only used for that."
              error={errors.parent}
            >
              {(p) => <input {...p} type="email" autoComplete="off" maxLength={120} value={form.parent} onChange={set('parent')} />}
            </Field>
          </>
        )}

        <HomePlaceFields value={form.home} onChange={(home) => setForm((f) => ({ ...f, home }))} />

        <label className="check">
          <input type="checkbox" checked={form.terms} onChange={set('terms')} />
          <span>
            I agree to CourtLink's <Link to="/terms">terms of use</Link> and <Link to="/rules">community rules</Link>, and I've read the{' '}
            <Link to="/privacy">privacy notice</Link>.
          </span>
        </label>
        {errors.terms && <span className="field-error">{errors.terms}</span>}

        <FormError>{formError}</FormError>
        <button type="submit" className="btn btn-primary" disabled={busy || tooYoung}>
          {busy ? 'Setting up your account…' : 'Finish signing up'}
        </button>
      </form>
      <p className="muted" style={{ fontSize: 14 }}>
        Changed your mind?{' '}
        <button type="button" className="btn-text" style={{ padding: 0 }} disabled={removing} onClick={removeSignIn}>
          Remove this sign-in
        </button>{' '}
        and CourtLink keeps nothing about you.
      </p>
    </div>
  )
}
