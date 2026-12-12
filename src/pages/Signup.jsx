import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { friendlyAuthError, useAuth } from '../lib/auth.jsx'
import HomePlaceFields from '../components/HomePlaceFields.jsx'
import { ageFrom } from '../lib/dates.js'
import { Field, FormError } from '../components/Form.jsx'
import { safeNext } from './Login.jsx'
import { useTitle } from '../lib/useTitle.js'
import GoogleButton from '../components/GoogleButton.jsx'
import UsernameField from '../components/UsernameField.jsx'
import { USERNAME_HELP, usernameProblem } from '../lib/username.js'
import Credit from '../components/Credit.jsx'
import { supabase } from '../lib/supabase.js'

const todayISO = () => new Date().toISOString().slice(0, 10)

export default function Signup() {
  useTitle('Create an account')
  const auth = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const next = safeNext(params)

  const [form, setForm] = useState({ name: '', email: '', password: '', dob: '', parent: '', home: { country: '', region: '', city: '', area: '' }, terms: false })
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [busy, setBusy] = useState(false)
  const [checkEmail, setCheckEmail] = useState(false)
  const [resent, setResent] = useState('')

  useEffect(() => {
    if (auth.user && !busy) navigate(next, { replace: true })
  }, [auth.user, busy, navigate, next])

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }))
  const age = form.dob ? ageFrom(form.dob) : null
  const tooYoung = age !== null && age < 13
  const isTeen = age !== null && age >= 13 && age < 18

  function validate() {
    const e = {}
    const nameProblem = usernameProblem(form.name)
    if (nameProblem) e.name = nameProblem
    if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) e.email = 'Enter a valid email address.'
    if (form.password.length < 8) e.password = 'Use at least 8 characters.'
    if (!form.dob || age === null || age > 110 || form.dob > todayISO()) e.dob = 'Enter your date of birth.'
    else if (tooYoung) e.dob = 'CourtLink is for players aged 13 and over.'
    if (isTeen && !/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(form.parent.trim())) e.parent = "Enter your parent or guardian's email address."
    else if (isTeen && form.parent.trim().toLowerCase() === form.email.trim().toLowerCase()) e.parent = "Use your parent or guardian's email, not your own."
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
        displayName: form.name.trim().toLowerCase(),
        dateOfBirth: form.dob,
        parentContact: isTeen ? form.parent.trim() : '',
        homeRegion: form.home.region,
        homeCity: form.home.city,
        homeArea: form.home.area.trim(),
      })
      // Stay "busy" on success so the logged in redirect above doesn't race this one.
      if (data.session) navigate('/profile/edit?welcome=1', { replace: true })
      else {
        setCheckEmail(true)
        setBusy(false)
      }
    } catch (err) {
      // The username is checked again when the account is made; if someone took it a moment ago, say so on the field.
      if (/database error saving new user/i.test(String(err?.message || ''))) {
        const { data } = await supabase.rpc('username_check', { p_name: form.name.trim().toLowerCase() })
        if (data && !data.ok) {
          setErrors((x) => ({ ...x, name: data.message }))
          setBusy(false)
          return
        }
      }
      setFormError(friendlyAuthError(err))
      setBusy(false)
    }
  }

  if (checkEmail) {
    return (
      <div className="page page-narrow">
        <h1 className="page-title">Check your email</h1>
        <p>
          We sent a link to <strong>{form.email.trim()}</strong>. Open it to confirm your email and finish creating your account.
        </p>
        <p className="muted">It can take a few minutes. If you don't see it, check your spam or junk folder.</p>
        <button
          type="button"
          className="btn btn-secondary"
          style={{ alignSelf: 'flex-start' }}
          disabled={resent === 'Sending…'}
          onClick={async () => {
            setResent('Sending…')
            try {
              await auth.resendConfirmation(form.email.trim())
              setResent('We sent it again.')
            } catch (err) {
              setResent(err.message)
            }
          }}
        >
          Send the email again
        </button>
        {resent && (
          <p className="muted" role="status" style={{ margin: 0 }}>
            {resent}
          </p>
        )}
        <Link to="/login">Already confirmed? Log in</Link>
      </div>
    )
  }

  return (
    <div className="page page-narrow">
      <h1 className="page-title">Create your account</h1>
      <p className="muted">Free, for players aged 13 and over.</p>
      <GoogleButton />
      <form className="card form" onSubmit={submit} noValidate>
        <UsernameField
          value={form.name}
          onChange={(v) => {
            setForm((f) => ({ ...f, name: v }))
            setErrors((x) => ({ ...x, name: undefined }))
          }}
          error={errors.name}
          help={`${USERNAME_HELP} Don't use your full real name, especially if you're under 18.`}
        />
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
            <Field
              label="Parent or guardian's email"
              help="Once you confirm your own email, we email them a link to approve your account. It's only used for that."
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
          {busy ? 'Creating your account…' : 'Create account'}
        </button>
      </form>
      <p className="muted">
        Already have an account? <Link to={`/login?next=${encodeURIComponent(next)}`}>Log in</Link>
      </p>
      <Credit />
    </div>
  )
}
