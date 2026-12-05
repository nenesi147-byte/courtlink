import { useEffect, useState } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { friendlyAuthError, useAuth } from '../lib/auth.jsx'
import HomePlaceFields from '../components/HomePlaceFields.jsx'
import { Chip } from '../components/Controls.jsx'
import { Field, FormError } from '../components/Form.jsx'
import { useTitle } from '../lib/useTitle.js'
import { takeInvite } from '../lib/invite.js'

const POSITIONS = [
  ['PG', 'Point guard'],
  ['SG', 'Shooting guard'],
  ['SF', 'Small forward'],
  ['PF', 'Power forward'],
  ['C', 'Center'],
]
const SKILLS = ['Beginner', 'Intermediate', 'Advanced']
const STYLES = ['Shooter', 'Slasher', 'Playmaker', 'Defender', 'Rebounder', 'All around']

export default function EditProfile() {
  useTitle('Edit profile')
  const auth = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const welcome = params.get('welcome') === '1'
  const [form, setForm] = useState(null)
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!auth.profile || form) return
    const p = auth.profile
    const priv = auth.privateProfile || {}
    setForm({
      name: p.display_name || '',
      positions: p.positions || [],
      skill: p.skill || '',
      styles: p.play_style || [],
      years: p.years_playing ?? '',
      bio: p.bio || '',
      home: {
        country: '',
        region: priv.home_region || '',
        city: priv.home_city || '',
        area: priv.home_area || '',
      },
    })
  }, [auth.profile, auth.privateProfile, form])

  if (!auth.ready) return null
  if (!auth.user) return <Navigate to="/login?next=%2Fprofile%2Fedit" replace />
  if (!form) return <div className="page"><div className="skeleton" /></div>

  const teen = auth.isTeen
  const toggle = (key, value, max) =>
    setForm((f) => {
      const list = f[key]
      if (list.includes(value)) return { ...f, [key]: list.filter((x) => x !== value) }
      if (max && list.length >= max) return f
      return { ...f, [key]: list.concat(value) }
    })

  async function submit(e) {
    e.preventDefault()
    setFormError('')
    const next = {}
    if (!form.name.trim()) next.name = 'Enter the name other players will see.'
    const years = form.years === '' ? null : Number(form.years)
    if (years !== null && (!Number.isInteger(years) || years < 0 || years > 60)) next.years = 'Enter a whole number from 0 to 60.'
    setErrors(next)
    if (Object.keys(next).length) return

    setBusy(true)
    try {
      const changes = { display_name: form.name.trim().slice(0, 40), positions: form.positions }
      if (!teen) Object.assign(changes, { skill: form.skill || null, play_style: form.styles, years_playing: years, bio: form.bio.trim() || null })
      await auth.saveProfile(changes)
      const home = form.home
      await auth.savePrivate({
        home_region: home.region || null,
        home_city: home.region ? home.city || null : null,
        home_area: home.region ? home.area.trim() || null : null,
      })
      await auth.reloadProfile()
      navigate(welcome ? afterWelcome() : '/profile')
    } catch (err) {
      setFormError(friendlyAuthError(err))
      setBusy(false)
    }
  }

  return (
    <div className="page page-narrow">
      <h1 className="page-title">{welcome ? 'Welcome to CourtLink' : 'Edit profile'}</h1>
      {welcome && <p className="muted">Your account is ready. Add a few details so organizers know how you play. You can change these any time.</p>}
      {teen && <p className="note-dashed">Teen profiles show a first name and positions only, so other details aren't asked for.</p>}

      <form className="card form" onSubmit={submit} noValidate>
        <Field label="Name other players see" help={teen ? 'First name only.' : 'First name and last initial, like Kofi B.'} error={errors.name}>
          {(p) => <input {...p} maxLength={40} value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />}
        </Field>

        <div className="filter-group" role="group" aria-label="Positions">
          <span className="label">Positions</span>
          <div className="chip-row">
            {POSITIONS.map(([code, label]) => (
              <Chip key={code} on={form.positions.includes(code)} onClick={() => toggle('positions', code)}>
                {label}
              </Chip>
            ))}
          </div>
        </div>

        {!teen && (
          <>
            <div className="filter-group" role="group" aria-label="Skill level">
              <span className="label">Skill level</span>
              <div className="chip-row">
                {SKILLS.map((s) => (
                  <Chip key={s} on={form.skill === s} onClick={() => setForm((f) => ({ ...f, skill: f.skill === s ? '' : s }))}>
                    {s}
                  </Chip>
                ))}
              </div>
            </div>

            <div className="filter-group" role="group" aria-label="Playing style, up to 3">
              <span className="label">Playing style (up to 3)</span>
              <div className="chip-row">
                {STYLES.map((s) => (
                  <Chip key={s} on={form.styles.includes(s)} onClick={() => toggle('styles', s, 3)}>
                    {s}
                  </Chip>
                ))}
              </div>
            </div>

            <Field label="Years playing" error={errors.years}>
              {(p) => <input {...p} type="number" inputMode="numeric" min={0} max={60} value={form.years} onChange={(e) => setForm((f) => ({ ...f, years: e.target.value }))} />}
            </Field>

            <Field label="About you" help={`${200 - form.bio.length} characters left. Don't add phone numbers or addresses.`}>
              {(p) => <textarea {...p} rows={3} maxLength={200} value={form.bio} onChange={(e) => setForm((f) => ({ ...f, bio: e.target.value }))} />}
            </Field>
          </>
        )}

        <HomePlaceFields legend="Home area (private)" value={form.home} onChange={(home) => setForm((f) => ({ ...f, home }))} />

        <FormError>{formError}</FormError>
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy ? 'Saving…' : 'Save profile'}
        </button>
        {!welcome && (
          <Link to="/profile" className="btn btn-secondary">
            Cancel
          </Link>
        )}
      </form>
    </div>
  )
}

// After the welcome step, someone who signed up from a court invite goes back to that court.
function afterWelcome() {
  const court = takeInvite()
  return court ? `/courts/${court}?join=1` : '/profile'
}
