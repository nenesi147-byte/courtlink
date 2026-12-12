import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { Field, FormError } from '../components/Form.jsx'
import { SlideChoice, Switch } from '../components/Controls.jsx'
import { useShortcuts } from '../lib/shortcuts.jsx'
import NotificationSettings from '../components/NotificationSettings.jsx'
import { PrivateChatSettings } from '../components/ChatKeys.jsx'
import BackButton from '../components/BackButton.jsx'
import { useTheme } from '../lib/theme.jsx'
import { useAuth } from '../lib/auth.jsx'
import { useBlocks } from '../lib/blocks.jsx'
import { friendlyDbError } from '../lib/inbox.jsx'
import { useTitle } from '../lib/useTitle.js'
import { CONTACT_EMAIL } from '../lib/site.js'
import Credit from '../components/Credit.jsx'
import { onStorageChoice, setStorageChoice, storageChoice } from '../lib/storage.js'

const MIN_PASSWORD = 8

export default function Settings() {
  const auth = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  useTitle('Settings')
  // A link such as /settings#shortcuts opens on that section (after the page's own jump to the top).
  const { hash } = useLocation()
  useEffect(() => {
    if (!hash) return
    const frame = requestAnimationFrame(() => document.getElementById(hash.slice(1))?.scrollIntoView({ block: 'start' }))
    return () => cancelAnimationFrame(frame)
  }, [hash])
  return (
    <div className="page page-narrow">
      <BackButton />
      <h1 className="page-title">Settings</h1>
      {params.get('deleted') === '1' && !auth.user && (
        <p className="note-warm" role="status">
          Your account was deleted. Thanks for playing on CourtLink.
        </p>
      )}

      <section className="card" style={{ gap: 10 }} aria-labelledby="account">
        <h2 id="account" className="settings-title">
          Account
        </h2>
        {auth.user ? (
          <>
            <p className="muted">Logged in as {auth.user.email}</p>
            <ChangePassword />
            <button
              type="button"
              className="btn btn-secondary"
              onClick={async () => {
                await auth.signOut()
                navigate('/')
              }}
            >
              Log out
            </button>
          </>
        ) : (
          <>
            <p className="muted">You're browsing without an account.</p>
            <Link className="btn btn-primary" to="/login?next=%2Fsettings">
              Log in
            </Link>
          </>
        )}
      </section>

      {auth.user && <NotificationSettings />}
      <Appearance />
      <BrowserStorage />
      <KeyboardShortcuts />
      {auth.user && !auth.isTeen && <PrivateChatSettings />}
      {auth.user && <BlockedPlayers />}
      {auth.user && (
        <section className="card" style={{ gap: 10 }} aria-labelledby="feedback">
          <h2 id="feedback" className="settings-title">
            Feedback
          </h2>
          <p className="muted" style={{ fontSize: 13, margin: 0 }}>
            Found a problem, or have an idea for CourtLink? Tell us.
          </p>
          <Link className="btn btn-secondary" to="/feedback">
            Send feedback
          </Link>
        </section>
      )}
      {auth.user && <DeleteAccount />}

      <nav className="about-links" aria-label="About CourtLink">
        <Link to="/rules">Community rules</Link>
        <Link to="/terms">Terms of use</Link>
        <Link to="/privacy">Privacy notice</Link>
        <a href={`mailto:${CONTACT_EMAIL}`}>Contact: {CONTACT_EMAIL}</a>
      </nav>
      <Credit />
    </div>
  )
}

const APPEARANCE = [
  ['system', 'Match my device'],
  ['light', 'Light'],
  ['dark', 'Dark'],
]

function Appearance() {
  const { choice, setChoice } = useTheme()
  return (
    <section className="card" style={{ gap: 10 }} aria-labelledby="appearance">
      <h2 id="appearance" className="settings-title">
        Appearance
      </h2>
      <SlideChoice label="Light or dark" options={APPEARANCE.map(([key, label]) => ({ value: key, label }))} value={choice} onPick={setChoice} />
      {choice === 'system' && (
        <p className="muted" style={{ fontSize: 13, margin: 0 }}>
          Light or dark follows your phone or computer, and changes when it does.
        </p>
      )}
    </section>
  )
}

function BrowserStorage() {
  const [choice, setChoice] = useState(storageChoice)
  useEffect(() => onStorageChoice(setChoice), [])
  return (
    <section className="card" style={{ gap: 10 }} aria-labelledby="browser-storage">
      <h2 id="browser-storage" className="settings-title">
        Saved in this browser
      </h2>
      <SlideChoice
        label="Saved in this browser"
        options={[
          { value: 'all', label: 'Login and settings' },
          { value: 'essential', label: 'Login only' },
        ]}
        value={choice}
        onPick={setStorageChoice}
      />
      <p className="muted" style={{ fontSize: 13, margin: 0 }}>
        {choice === 'all'
          ? 'CourtLink remembers your login and chat key, light or dark mode, the last place you searched, and whether you closed the welcome message or the home screen tip.'
          : 'CourtLink remembers only your login and chat key. Light or dark mode and your last search reset on each visit, the welcome message can show again on your next visit, and the home screen tip stays hidden.'}
      </p>
    </section>
  )
}

// Computers only. The switch is saved on the account, so someone who needs the keys off (they can fire
// by accident with voice control) turns them off once.
function KeyboardShortcuts() {
  const shortcuts = useShortcuts()
  const [on, setOn] = useState(shortcuts.on)
  const [error, setError] = useState('')
  useEffect(() => setOn(shortcuts.on), [shortcuts.on])
  if (!shortcuts.available) return null

  async function change(next) {
    setOn(next)
    setError('')
    try {
      await shortcuts.setOn(next)
    } catch {
      setOn(!next)
      setError("That didn't save. Try again.")
    }
  }

  return (
    <section className="card" style={{ gap: 10 }} aria-labelledby="shortcuts">
      <h2 id="shortcuts" className="settings-title">
        Keyboard shortcuts
      </h2>
      <div className="setting-switch">
        <Switch
          on={on}
          onChange={change}
          label="Use keyboard shortcuts"
          description={
            shortcuts.saved
              ? "Single keys, like G to create a game. They don't run while you're typing."
              : "Single keys, like G to create a game. They don't run while you're typing. Log in to save this choice."
          }
        />
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
      </div>
      <button type="button" className="btn btn-secondary" style={{ alignSelf: 'flex-start' }} onClick={shortcuts.showList}>
        See the shortcuts
      </button>
    </section>
  )
}

function ChangePassword() {
  const auth = useAuth()
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState({ current: '', next: '', again: '' })
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [done, setDone] = useState(false)
  const [busy, setBusy] = useState(false)
  const set = (key) => (e) => {
    setForm((f) => ({ ...f, [key]: e.target.value }))
    setErrors((x) => ({ ...x, [key]: undefined }))
  }

  async function submit(e) {
    e.preventDefault()
    setFormError('')
    const errs = {}
    if (!form.current) errs.current = 'Enter your current password.'
    if (form.next.length < MIN_PASSWORD) errs.next = `Use at least ${MIN_PASSWORD} characters.`
    if (form.again !== form.next) errs.again = "This doesn't match your new password."
    setErrors(errs)
    if (Object.keys(errs).length) return
    setBusy(true)
    try {
      await auth.changePassword(form.current, form.next)
      setForm({ current: '', next: '', again: '' })
      setDone(true)
      setOpen(false)
    } catch (err) {
      setFormError(err.message)
    }
    setBusy(false)
  }

  if (!open) {
    return (
      <>
        {done && (
          <p className="note-warm" role="status">
            Your password is changed.
          </p>
        )}
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => {
            setOpen(true)
            setDone(false)
          }}
        >
          Change password
        </button>
      </>
    )
  }
  return (
    <form className="form sub-form" onSubmit={submit} noValidate aria-label="Change password">
      <Field label="Current password" error={errors.current}>
        {(p) => <input {...p} type="password" autoComplete="current-password" value={form.current} onChange={set('current')} />}
      </Field>
      <Field label="New password" help={`At least ${MIN_PASSWORD} characters.`} error={errors.next}>
        {(p) => <input {...p} type="password" autoComplete="new-password" value={form.next} onChange={set('next')} />}
      </Field>
      <Field label="New password again" error={errors.again}>
        {(p) => <input {...p} type="password" autoComplete="new-password" value={form.again} onChange={set('again')} />}
      </Field>
      <FormError>{formError}</FormError>
      <button type="submit" className="btn btn-primary" disabled={busy}>
        {busy ? 'Saving…' : 'Save new password'}
      </button>
      <button type="button" className="btn btn-secondary" onClick={() => setOpen(false)} disabled={busy}>
        Cancel
      </button>
      <p className="field-help" style={{ margin: 0 }}>
        Forgot your current password? <Link to="/forgot-password">Get a reset link by email</Link>.
      </p>
    </form>
  )
}

function BlockedPlayers() {
  const blocks = useBlocks()
  const [busyId, setBusyId] = useState(null)
  const [error, setError] = useState('')

  async function unblock(id) {
    setBusyId(id)
    setError('')
    try {
      await blocks.unblock(id)
    } catch (e) {
      setError(friendlyDbError(e, "That didn't go through. Try again."))
    }
    setBusyId(null)
  }

  return (
    <section className="card" style={{ gap: 10 }} aria-labelledby="blocked">
      <h2 id="blocked" className="settings-title">
        Blocked players
      </h2>
      <p className="muted" style={{ fontSize: 13 }}>
        Blocked players can't message you or ask to join your games, and you won't see their games. They aren't told. Block someone from their profile or
        from a chat.
      </p>
      {!blocks.loaded && <div className="skeleton" style={{ height: 40 }} />}
      {blocks.loaded && blocks.list.length === 0 && <p>You haven't blocked anyone.</p>}
      {blocks.list.length > 0 && (
        <ul className="blocked-list">
          {blocks.list.map((b) => (
            <li key={b.id}>
              <span>{b.name}</span>
              <button type="button" className="btn btn-secondary btn-small" onClick={() => unblock(b.id)} disabled={busyId === b.id}>
                {busyId === b.id ? 'Unblocking…' : 'Unblock'}
              </button>
            </li>
          ))}
        </ul>
      )}
      {error && <p className="form-error">{error}</p>}
    </section>
  )
}

function DeleteAccount() {
  const auth = useAuth()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [password, setPassword] = useState('')
  const [typed, setTyped] = useState('')
  const [formError, setFormError] = useState('')
  const [busy, setBusy] = useState(false)
  const ready = password && typed.trim().toUpperCase() === 'DELETE'

  async function submit(e) {
    e.preventDefault()
    if (!ready) return
    setBusy(true)
    setFormError('')
    try {
      await auth.deleteAccount(password)
      navigate('/settings?deleted=1', { replace: true })
    } catch (err) {
      setFormError(err.message)
      setBusy(false)
    }
  }

  return (
    <section className="card danger-card" style={{ gap: 10 }} aria-labelledby="delete-account">
      <h2 id="delete-account" className="settings-title">
        Delete account
      </h2>
      {!open ? (
        <button type="button" className="btn btn-secondary btn-quiet-danger" onClick={() => setOpen(true)}>
          Delete my account
        </button>
      ) : (
        <form className="form sub-form" onSubmit={submit} noValidate aria-label="Delete account">
          <p>This can't be undone. When you delete your account:</p>
          <ul className="plain-list">
            <li>Your profile, private details, requests and chats are deleted.</li>
            <li>Upcoming games you organize are cancelled, and players who asked to join are told.</li>
            <li>Spots you held in other games open up for someone else.</li>
            <li>Courts you added stay on CourtLink without your name. Remove them first if you want them gone.</li>
          </ul>
          <Field label="Your password">
            {(p) => <input {...p} type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />}
          </Field>
          <Field label="Type DELETE to confirm">
            {(p) => <input {...p} autoComplete="off" value={typed} onChange={(e) => setTyped(e.target.value)} />}
          </Field>
          <FormError>{formError}</FormError>
          <button type="submit" className="btn btn-danger" disabled={!ready || busy}>
            {busy ? 'Deleting…' : 'Delete my account for good'}
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => setOpen(false)} disabled={busy}>
            Keep my account
          </button>
        </form>
      )}
    </section>
  )
}
