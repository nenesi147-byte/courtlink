import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase.js'
import { useAuth } from '../lib/auth.jsx'
import { PUSH_ERRORS, permission, pushSupport, thisDeviceSubscription, turnOff, turnOn } from '../lib/push.js'
import { Switch } from './Controls.jsx'
import { InstallSteps } from './Install.jsx'

const DEFAULTS = { messages: true, requests: true, answers: true, cancellations: true, reminders: true }

// Turn notifications on or off for this device, and choose what you hear about.
export default function NotificationSettings() {
  const auth = useAuth()
  const support = pushSupport()
  const [deviceOn, setDeviceOn] = useState(null)
  const [prefs, setPrefs] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [note, setNote] = useState('')
  const [blocked, setBlocked] = useState(permission() === 'denied')
  const [showSteps, setShowSteps] = useState(false)

  useEffect(() => {
    let active = true
    thisDeviceSubscription()
      .then((sub) => active && setDeviceOn(Boolean(sub)))
      .catch(() => active && setDeviceOn(false))
    supabase
      .from('notification_prefs')
      .select('messages, requests, answers, cancellations, reminders')
      .maybeSingle()
      .then(({ data }) => active && setPrefs(data || DEFAULTS))
    return () => {
      active = false
    }
  }, [])

  async function switchDevice(on) {
    setBusy(true)
    setError('')
    setNote('')
    try {
      if (on) await turnOn()
      else await turnOff()
      setDeviceOn(on)
    } catch (e) {
      if (e.message === 'blocked') setBlocked(true)
      setError(PUSH_ERRORS[e.message] || "That didn't work on this device. Try again.")
    }
    setBusy(false)
  }

  async function savePref(key, value) {
    const next = { ...prefs, [key]: value }
    setPrefs(next)
    setError('')
    const { error: e } = await supabase.rpc('set_notification_prefs', {
      p_messages: next.messages,
      p_requests: next.requests,
      p_answers: next.answers,
      p_cancellations: next.cancellations,
      p_reminders: next.reminders,
    })
    if (e) {
      setPrefs(prefs)
      setError("Your choice wasn't saved. Try again.")
    }
  }

  async function test() {
    setNote('')
    setError('')
    const { data, error: e } = await supabase.rpc('send_test_notification')
    if (e || !data) setError("The test didn't send. Turn notifications off and on again, then retry.")
    else setNote('Test sent. It should appear within a few seconds.')
  }

  return (
    <section className="card" style={{ gap: 10 }} aria-labelledby="notifications">
      <h2 id="notifications" className="settings-title">
        Notifications
      </h2>

      {support === 'ios-home-screen' && (
        <div className="note-warm" style={{ display: 'flex', flexDirection: 'column', gap: 8, alignItems: 'flex-start' }}>
          <p style={{ margin: 0 }}>
            On iPhone and iPad, notifications only work once CourtLink is on your Home Screen. Add it, open CourtLink from the new icon, and come back here.
          </p>
          <button type="button" className="btn btn-secondary btn-small" onClick={() => setShowSteps(true)}>
            Show me how
          </button>
        </div>
      )}
      {showSteps && <InstallSteps platform="ios" onClose={() => setShowSteps(false)} />}
      {support === 'unsupported' && <p className="note-dashed">This browser can't show notifications. Try Chrome, Edge, Firefox or Safari.</p>}

      {support === 'ok' && (
        <>
          <p className="muted" style={{ fontSize: 13 }}>
            Get a notification on this device when something happens, even when CourtLink is closed. Each phone or computer is turned on separately.
          </p>
          {blocked && !deviceOn && <p className="note-dashed">{PUSH_ERRORS.blocked}</p>}
          {deviceOn === null ? (
            <div className="skeleton" style={{ height: 44 }} />
          ) : deviceOn ? (
            <>
              <p className="status-line" role="status">
                On for this device
              </p>
              <div className="share-actions">
                <button type="button" className="btn btn-secondary btn-small" onClick={test} disabled={busy}>
                  Send a test
                </button>
                <button type="button" className="btn btn-secondary btn-small" onClick={() => switchDevice(false)} disabled={busy}>
                  {busy ? 'Turning off…' : 'Turn off on this device'}
                </button>
              </div>
            </>
          ) : (
            <button type="button" className="btn btn-primary" onClick={() => switchDevice(true)} disabled={busy}>
              {busy ? 'Turning on…' : 'Turn on notifications on this device'}
            </button>
          )}
        </>
      )}

      <div className="filter-group" role="group" aria-label="What to get notifications about">
        <span className="label">Tell me about</span>
        {prefs === null ? (
          <div className="skeleton" style={{ height: 44 }} />
        ) : (
          <>
            {!auth.isTeen && <Switch on={prefs.messages} onChange={(v) => savePref('messages', v)} label="New messages" />}
            {!auth.isTeen && (
              <Switch on={prefs.requests} onChange={(v) => savePref('requests', v)} label="Requests to join my games" description="Including players who withdraw." />
            )}
            <Switch on={prefs.answers} onChange={(v) => savePref('answers', v)} label="Answers to my requests" />
            <Switch on={prefs.cancellations} onChange={(v) => savePref('cancellations', v)} label="Games I asked to join being changed or cancelled" />
            <Switch
              on={prefs.reminders !== false}
              onChange={(v) => savePref('reminders', v)}
              label="Reminders before my games"
              description="About an hour before a game you're organizing or playing in."
            />
          </>
        )}
      </div>
      {note && (
        <p className="note-warm" role="status">
          {note}
        </p>
      )}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
    </section>
  )
}
