import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { friendlyAuthError, useAuth } from '../lib/auth.jsx'
import HomePlaceFields from '../components/HomePlaceFields.jsx'
import { Chip, SlideChoice } from '../components/Controls.jsx'
import { Field, FormError } from '../components/Form.jsx'
import { useTitle } from '../lib/useTitle.js'
import { takeInvite } from '../lib/invite.js'
import UsernameField from '../components/UsernameField.jsx'
import { USERNAME_MESSAGES, usernameProblem } from '../lib/username.js'
import Avatar from '../components/Avatar.jsx'
import PhotoCropper from '../components/PhotoCropper.jsx'
import { AVATAR_ERRORS, checkPicked, removeAvatar, saveAvatar } from '../lib/avatars.js'
import { friendlyDbError } from '../lib/inbox.jsx'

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
    const original = (auth.profile.display_name || '').trim().toLowerCase()
    const typed = form.name.trim().toLowerCase()
    const renamed = typed !== original
    if (renamed) {
      const nameProblem = usernameProblem(typed)
      if (nameProblem) next.name = nameProblem
    }
    const years = form.years === '' ? null : Number(form.years)
    if (years !== null && (!Number.isInteger(years) || years < 0 || years > 60)) next.years = 'Enter a whole number from 0 to 60.'
    setErrors(next)
    if (Object.keys(next).length) return

    setBusy(true)
    try {
      // The name is only sent when it changed, so an older name that isn't a username is left alone.
      const changes = { positions: form.positions }
      if (renamed) changes.display_name = typed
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
      const text = String(err?.message || '')
      if (USERNAME_MESSAGES.some((m) => text.startsWith(m))) setErrors((x) => ({ ...x, name: text }))
      else setFormError(friendlyAuthError(err))
      setBusy(false)
    }
  }

  return (
    <div className="page page-narrow">
      <h1 className="page-title">{welcome ? 'Welcome to CourtLink' : 'Edit profile'}</h1>
      {welcome && <p className="muted">Your account is ready. Add a few details so organizers know how you play. You can change these any time.</p>}
      {teen && <p className="note-dashed">Teen profiles show a username and positions only, so other details aren't asked for.</p>}

      <form className="card form" onSubmit={submit} noValidate>
        <PhotoField auth={auth} />
        <NameField profile={auth.profile} value={form.name} error={errors.name} teen={teen} onChange={(v) => {
          setForm((f) => ({ ...f, name: v }))
          setErrors((x) => ({ ...x, name: undefined }))
        }} />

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
              <SlideChoice
                options={SKILLS.map((s) => ({ value: s, label: s }))}
                value={form.skill}
                onPick={(s) => setForm((f) => ({ ...f, skill: f.skill === s ? '' : s }))}
              />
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

// Your profile photo. It saves as soon as you choose it, separately from the rest of the form.
function PhotoField({ auth }) {
  const profile = auth.profile
  const teen = auth.isTeen
  const input = useRef(null)
  const [picked, setPicked] = useState(null)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [cropError, setCropError] = useState('')
  const [confirming, setConfirming] = useState(false)
  const [said, setSaid] = useState('')
  const has = Boolean(profile.photo_path)
  const allowed = profile.account_status === 'active'

  function pick(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setSaid('')
    setCropError('')
    const problem = checkPicked(file)
    setError(problem ? AVATAR_ERRORS[problem] : '')
    if (!problem) setPicked(file)
  }

  async function save(blob) {
    setBusy('save')
    setCropError('')
    try {
      await saveAvatar(profile.id, teen, blob, profile.photo_path)
      await auth.reloadProfile()
      setPicked(null)
      setSaid('Your photo is saved.')
    } catch (e) {
      setCropError(friendlyDbError(e, "We couldn't save that photo. Check your connection, wait a minute and try again."))
    }
    setBusy('')
  }

  async function remove() {
    setBusy('remove')
    setError('')
    try {
      await removeAvatar(profile.id)
      await auth.reloadProfile()
      setSaid('Your photo is removed.')
    } catch (e) {
      setError(friendlyDbError(e, "We couldn't remove your photo. Try again."))
    }
    setConfirming(false)
    setBusy('')
  }

  return (
    <div className="field">
      <span className="label">Profile photo</span>
      <div className="photo-field">
        <Avatar id={profile.id} name={profile.display_name} photo={profile.photo_path ?? null} teen={teen} size="xl" />
        <div className="photo-field-side">
          {allowed ? (
            <div className="photo-field-actions">
              {/* Not shown at all: the button below opens it. Hidden inline, because form styles size every input. */}
              <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" style={{ display: 'none' }} onChange={pick} />
              {confirming ? (
                <>
                  <button type="button" className="btn btn-danger btn-small" disabled={Boolean(busy)} onClick={remove}>
                    {busy === 'remove' ? 'Removing…' : 'Yes, remove it'}
                  </button>
                  <button type="button" className="btn btn-secondary btn-small" disabled={Boolean(busy)} onClick={() => setConfirming(false)}>
                    Keep it
                  </button>
                </>
              ) : (
                <>
                  <button type="button" className="btn btn-secondary btn-small" disabled={Boolean(busy)} onClick={() => input.current?.click()}>
                    {has ? 'Change photo' : 'Add a photo'}
                  </button>
                  {has && (
                    <button type="button" className="btn btn-secondary btn-small btn-quiet-danger" disabled={Boolean(busy)} onClick={() => setConfirming(true)}>
                      Remove photo
                    </button>
                  )}
                </>
              )}
            </div>
          ) : (
            <span className="field-help">You can add a photo once your account is active.</span>
          )}
          <span className="field-help">
            {teen ? 'Only you and the pioneers of your court can see your photo.' : 'Anyone can see your photo, like the rest of your profile.'} Use a picture of
            yourself that follows the <Link to="/rules">rules</Link>.
          </span>
        </div>
      </div>
      {error && (
        <span className="form-error" role="alert">
          {error}
        </span>
      )}
      <span className="visually-hidden" role="status">
        {said}
      </span>
      {picked && <PhotoCropper file={picked} busy={busy === 'save'} error={cropError} onDone={save} onCancel={() => setPicked(null)} />}
    </div>
  )
}

const changeDate = (iso) => new Date(new Date(iso).getTime() + 30 * 24 * 3600 * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })

// The username box on Edit profile. Older names (from before usernames) stay as they are unless changed,
// and a username can be changed once every 30 days.
function NameField({ profile, value, error, teen, onChange }) {
  const original = (profile.display_name || '').trim().toLowerCase()
  const isUsername = Boolean(profile.username)
  const lockedUntil = profile.name_changed_at && Date.now() - new Date(profile.name_changed_at).getTime() < 30 * 24 * 3600 * 1000
  const renamed = value.trim().toLowerCase() !== original
  if (lockedUntil) {
    return (
      <div className="field">
        <span className="label">Username</span>
        <p style={{ margin: 0 }}>
          <strong>{profile.display_name}</strong>
        </p>
        <span className="field-help">You changed your username recently. You can change it again on {changeDate(profile.name_changed_at)}.</span>
      </div>
    )
  }
  const help = isUsername
    ? 'This is the name everyone sees. You can change it once every 30 days.'
    : 'Your current name stays as it is. If you change it, the new one has to be a username: 3 to 20 letters, numbers, full stops or underscores.'
  return (
    <UsernameField
      value={value}
      onChange={onChange}
      error={error}
      current={original}
      help={help}
      note={
        renamed ? (
          <span className="field-help">
            {isUsername ? `Your old username is held for 14 days, then anyone can take it. ` : ''}After saving, you can change it again in 30 days.
          </span>
        ) : teen ? (
          <span className="field-help">Players under 18 should pick a username that doesn't say who they are.</span>
        ) : null
      }
    />
  )
}
