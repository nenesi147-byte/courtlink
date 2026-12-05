import { useEffect, useState } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { friendlyAuthError, useAuth } from '../lib/auth.jsx'
import { useData } from '../lib/data.jsx'
import { Chip } from '../components/Controls.jsx'
import { Field, FormError } from '../components/Form.jsx'
import { useTitle } from '../lib/useTitle.js'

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
  const { cities: allCities } = useData()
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
      homeCity: priv.home_city || '',
      homeArea: priv.home_area || '',
    })
  }, [auth.profile, auth.privateProfile, form])

  if (!auth.ready) return null
  if (!auth.user) return <Navigate to="/login?next=%2Fprofile%2Fedit" replace />
  if (!form) return <div className="page"><div className="skeleton" /></div>

  const teen = auth.isTeen
  // Real cities, plus a sample city only if it is already saved as the home city.
  const cities = allCities.filter((c) => !c.isSample || c.id === auth.privateProfile?.home_city)
  const homeCity = cities.find((c) => c.id === form.homeCity)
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
      await auth.savePrivate({ home_city: form.homeCity || null, home_area: form.homeCity ? form.homeArea || null : null })
      await auth.reloadProfile()
      navigate('/profile')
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

        <fieldset className="field-group">
          <legend>Home area (private)</legend>
          <p className="field-help">Only you see this. CourtLink opens on this area when you search.</p>
          <div className="field-row">
            <Field label="City">
              {(p) => (
                <select {...p} value={form.homeCity} onChange={(e) => setForm((f) => ({ ...f, homeCity: e.target.value, homeArea: '' }))}>
                  <option value="">Not set</option>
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
                <select {...p} value={form.homeArea} onChange={(e) => setForm((f) => ({ ...f, homeArea: e.target.value }))} disabled={!homeCity}>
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
