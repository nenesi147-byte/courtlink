import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { friendlyAuthError, useAuth } from '../lib/auth.jsx'
import { useData } from '../lib/data.jsx'
import { ageFrom } from '../lib/dates.js'
import { Field, FormError } from '../components/Form.jsx'
import { safeNext } from './Login.jsx'
import { useTitle } from '../lib/useTitle.js'

const todayISO = () => new Date().toISOString().slice(0, 10)

export default function Signup() {
  useTitle('Create an account')
  const auth = useAuth()
  const { realCities: cities } = useData()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const next = safeNext(params)

  const [form, setForm] = useState({ name: '', email: '', password: '', dob: '', parent: '', homeCity: '', homeArea: '', terms: false })
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [busy, setBusy] = useState(false)
  const [checkEmail, setCheckEmail] = useState(false)

  useEffect(() => {
    if (auth.user && !busy) navigate(next, { replace: true })
  }, [auth.user, busy, navigate, next])

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }))
  const age = form.dob ? ageFrom(form.dob) : null
  const tooYoung = age !== null && age < 13
  const isTeen = age !== null && age >= 13 && age < 18
  const homeCity = cities.find((c) => c.id === form.homeCity)

  function validate() {
    const e = {}
    if (!form.name.trim()) e.name = 'Enter the name other players will see.'
    if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) e.email = 'Enter a valid email address.'
    if (form.password.length < 8) e.password = 'Use at least 8 characters.'
    if (!form.dob || age === null || age > 110 || form.dob > todayISO()) e.dob = 'Enter your date of birth.'
    else if (tooYoung) e.dob = 'CourtLink is for players aged 13 and over.'
    if (isTeen && !form.parent.trim()) e.parent = "Enter a parent or guardian's email or phone number."
    if (!form.terms) e.terms = 'You need to agree to the community rules to join.'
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
      const data = await auth.signUp({
        email: form.email.trim(),
        password: form.password,
        displayName: form.name.trim(),
        dateOfBirth: form.dob,
        parentContact: isTeen ? form.parent.trim() : '',
        homeCity: form.homeCity,
        homeArea: form.homeArea,
      })
      // Stay "busy" on success so the logged in redirect above doesn't race this one.
      if (data.session) navigate('/profile/edit?welcome=1', { replace: true })
      else {
        setCheckEmail(true)
        setBusy(false)
      }
    } catch (err) {
      setFormError(friendlyAuthError(err))
      setBusy(false)
    }
  }

  if (checkEmail) {
    return (
      <div className="page page-narrow">
        <h1 className="page-title">Check your email</h1>
        <p className="muted">We sent a link to {form.email}. Open it to finish creating your account, then log in.</p>
        <Link className="btn btn-primary" to="/login" style={{ alignSelf: 'flex-start' }}>
          Go to log in
        </Link>
      </div>
    )
  }

  return (
    <div className="page page-narrow">
      <h1 className="page-title">Create your account</h1>
      <p className="muted">Free, for players aged 13 and over.</p>
      <form className="card form" onSubmit={submit} noValidate>
        <Field label="Name other players see" help="First name and last initial, like Kofi B. Players under 18 show their first name only." error={errors.name}>
          {(p) => <input {...p} autoComplete="nickname" maxLength={40} value={form.name} onChange={set('name')} />}
        </Field>
        <Field label="Email" error={errors.email}>
          {(p) => <input {...p} type="email" autoComplete="email" value={form.email} onChange={set('email')} />}
        </Field>
        <Field label="Password" help="At least 8 characters." error={errors.password}>
          {(p) => <input {...p} type="password" autoComplete="new-password" value={form.password} onChange={set('password')} />}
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
            <Field label="Parent or guardian's email or phone" help="Only used to ask them to approve your account." error={errors.parent}>
              {(p) => <input {...p} maxLength={120} value={form.parent} onChange={set('parent')} />}
            </Field>
          </>
        )}

        <fieldset className="field-group">
          <legend>Home area (optional, private)</legend>
          <p className="field-help">Only you see this. CourtLink opens on this area when you search.</p>
          <div className="field-row">
            <Field label="City">
              {(p) => (
                <select {...p} value={form.homeCity} onChange={(e) => setForm((f) => ({ ...f, homeCity: e.target.value, homeArea: '' }))}>
                  <option value="">Choose later</option>
                  {cities.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              )}
            </Field>
            <Field label="Area">
              {(p) => (
                <select {...p} value={form.homeArea} onChange={set('homeArea')} disabled={!homeCity}>
                  <option value="">Any area</option>
                  {(homeCity?.areas || []).map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                </select>
              )}
            </Field>
          </div>
        </fieldset>

        <label className="check">
          <input type="checkbox" checked={form.terms} onChange={set('terms')} />
          <span>
            I agree to CourtLink's <Link to="/rules">community rules</Link>.
          </span>
        </label>
        {errors.terms && <span className="field-error">{errors.terms}</span>}

        <FormError>{formError}</FormError>
        <button type="submit" className="btn btn-primary" disabled={busy || tooYoung}>
          {busy ? 'Creating your account…' : 'Create account'}
        </button>
      </form>
      <p className="muted">
        Already have an account? <Link to={`/login?next=${encodeURIComponent(next)}`}>Log in</Link>
      </p>
    </div>
  )
}
