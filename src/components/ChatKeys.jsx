import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useKeys } from '../lib/keys.jsx'
import { useAuth } from '../lib/auth.jsx'
import { formatLinkCode } from '../lib/e2ee.js'
import { Sheet, Switch } from './Controls.jsx'

// Screens for the chat key: opening chats on a new device, saving the recovery key, and the
// Private chats part of Settings.

async function copy(text) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}

// Shows a recovery key once, with a way to copy it.
export function RecoveryKeyCard({ recovery, onSaved, savedLabel = "I've saved it" }) {
  const [copied, setCopied] = useState(false)
  return (
    <div className="recovery-card">
      <span className="label" id="recovery-label">
        Your recovery key
      </span>
      <code className="recovery-key" aria-labelledby="recovery-label">
        {recovery}
      </code>
      <button type="button" className="btn btn-secondary btn-small" onClick={async () => setCopied(await copy(recovery))}>
        {copied ? 'Copied' : 'Copy'}
      </button>
      <p className="muted" style={{ margin: 0, fontSize: 14 }}>
        Keep it somewhere safe, like a password manager or on paper. It opens your chats on a new phone or computer when you don't have this one. CourtLink
        can't see it, show it again or reset it.
      </p>
      <button type="button" className="btn btn-primary" onClick={onSaved}>
        {savedLabel}
      </button>
    </div>
  )
}

// In the Inbox, until the recovery key made with your chat key is saved.
export function RecoveryBanner() {
  const keys = useKeys()
  const [open, setOpen] = useState(false)
  if (!keys?.recovery) return null
  return (
    <>
      <div className="note-warm recovery-banner" role="status">
        <span>Save your recovery key so you can open your chats on a new phone or computer.</span>
        <button type="button" className="btn btn-secondary btn-small" onClick={() => setOpen(true)}>
          Show it
        </button>
      </div>
      {open && (
        <Sheet title="Save your recovery key" onClose={() => setOpen(false)}>
          <RecoveryKeyCard
            recovery={keys.recovery}
            onSaved={async () => {
              await keys.dismissRecovery()
              setOpen(false)
            }}
          />
        </Sheet>
      )}
    </>
  )
}

// On the new device: shows a code and waits for a signed in device to send the key.
function LinkWait({ onBack }) {
  const keys = useKeys()
  const [state, setState] = useState({ status: 'starting', code: '' })
  const attempt = useRef(0)
  const [round, setRound] = useState(0)

  useEffect(() => {
    let job = null
    const mine = ++attempt.current
    setState({ status: 'starting', code: '' })
    keys
      .startLink()
      .then((started) => {
        job = started
        if (mine !== attempt.current) return started.cancel()
        setState({ status: 'waiting', code: started.code })
        return started.done.then((result) => mine === attempt.current && setState((s) => ({ ...s, status: result })))
      })
      .catch((e) => mine === attempt.current && setState({ status: 'error', code: '', message: e.message }))
    return () => {
      attempt.current += 1
      job?.cancel()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [round])

  return (
    <div className="unlock-step">
      {state.status === 'starting' && <p className="muted">Getting a code…</p>}
      {state.status === 'waiting' && (
        <>
          <p style={{ margin: 0 }}>On a phone or computer where you're logged in to CourtLink, open Settings, then Private chats, then Link a device. Type this code there:</p>
          <code className="link-code" aria-label={`Code ${state.code.split('').join(' ')}`}>
            {formatLinkCode(state.code)}
          </code>
          <p className="muted" role="status" style={{ margin: 0, fontSize: 14 }}>
            Waiting for your other device. The code works for 10 minutes.
          </p>
        </>
      )}
      {(state.status === 'expired' || state.status === 'failed' || state.status === 'error') && (
        <>
          <p className="form-error" role="alert">
            {state.status === 'expired'
              ? 'That code expired.'
              : state.status === 'failed'
                ? "The key that arrived doesn't match your account. Try again."
                : state.message || "That didn't work. Try again."}
          </p>
          <button type="button" className="btn btn-secondary" onClick={() => setRound((n) => n + 1)}>
            Get a new code
          </button>
        </>
      )}
      <button type="button" className="btn-text" onClick={onBack}>
        Back
      </button>
    </div>
  )
}

// Shown instead of your chats when this device doesn't have your chat key yet.
export function UnlockChats() {
  const keys = useKeys()
  const [mode, setMode] = useState('choose')
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function run(fn) {
    setBusy(true)
    setError('')
    try {
      await fn()
    } catch (e) {
      setError(e.message || "That didn't work. Try again.")
    }
    setBusy(false)
  }

  const back = () => {
    setMode('choose')
    setError('')
  }

  return (
    <div className="card unlock-chats" style={{ gap: 12 }}>
      <h2 className="settings-title" style={{ margin: 0 }}>
        Open your chats on this device
      </h2>
      {mode === 'choose' && (
        <>
          <p style={{ margin: 0 }}>Your chats are end to end encrypted, so only your own devices can read them. This phone or computer needs your chat key first.</p>
          <button type="button" className="btn btn-primary" onClick={() => setMode('link')}>
            Use a device I'm logged in on
          </button>
          {keys.hasBackup && (
            <button type="button" className="btn btn-secondary" onClick={() => setMode('recovery')}>
              Use my recovery key
            </button>
          )}
          <button type="button" className="btn-text btn-quiet-danger" onClick={() => setMode('fresh')}>
            I can't do either. Start fresh
          </button>
        </>
      )}
      {mode === 'link' && <LinkWait onBack={back} />}
      {mode === 'recovery' && (
        <form
          className="unlock-step"
          onSubmit={(e) => {
            e.preventDefault()
            run(() => keys.unlockWithRecovery(typed))
          }}
        >
          <div className="field">
            <label htmlFor="recovery-input">Recovery key</label>
            <input
              id="recovery-input"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              placeholder="ABCD-EFGH-IJKL-MNOP-QRST-UVWX"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
            />
          </div>
          <button type="submit" className="btn btn-primary" disabled={busy || typed.replace(/[\s-]/g, '').length < 24}>
            {busy ? 'Opening…' : 'Open my chats'}
          </button>
          <button type="button" className="btn-text" onClick={back}>
            Back
          </button>
        </form>
      )}
      {mode === 'fresh' && (
        <div className="unlock-step">
          <p style={{ margin: 0 }}>
            <strong>Start fresh?</strong> You'll get a new chat key. Messages sent before now can't be opened on any device, and your other devices will need to be
            linked again. Your chats and the people in them stay.
          </p>
          <button type="button" className="btn btn-danger" disabled={busy} onClick={() => run(keys.startFresh)}>
            {busy ? 'Starting…' : 'Start fresh'}
          </button>
          <button type="button" className="btn-text" onClick={back}>
            Back
          </button>
        </div>
      )}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}

// Wraps anything that needs the chat key: it shows the right step until the key is ready.
export function KeysGate({ children }) {
  const keys = useKeys()
  if (!keys || keys.status === 'off' || keys.status === 'loading') return <div className="skeleton" />
  if (keys.status === 'unsupported') {
    return <p className="note-dashed">This browser can't open encrypted chats. Update it, or use a recent version of Chrome, Safari, Firefox or Edge.</p>
  }
  if (keys.status === 'error') {
    return (
      <div className="card" role="alert" style={{ gap: 10 }}>
        <p style={{ margin: 0 }}>We couldn't set up private chats on this device. Check your connection and try again.</p>
        <button type="button" className="btn btn-secondary" onClick={keys.reload}>
          Try again
        </button>
      </div>
    )
  }
  if (keys.status === 'locked') return <UnlockChats />
  return children
}

// A switch that hides swear words and slurs in your own chats. It's saved on your account, so it
// follows you to every device, and it only changes what you see.
function HideStrongLanguage() {
  const auth = useAuth()
  const saved = Boolean(auth.privateProfile?.hide_strong_language)
  const [on, setOn] = useState(saved)
  const [error, setError] = useState('')
  useEffect(() => setOn(saved), [saved])

  async function change(next) {
    setOn(next)
    setError('')
    try {
      await auth.savePrivate({ hide_strong_language: next })
      await auth.reloadProfile()
    } catch {
      setOn(!next)
      setError("That didn't save. Try again.")
    }
  }

  return (
    <div className="setting-switch">
      <Switch
        on={on}
        onChange={change}
        label="Hide strong language"
        description="Swear words and slurs in your chats show as ****. Only you see the change, and it doesn't change what anyone sent."
      />
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}

// Settings: hide strong language, link another device, make a new recovery key, or remove the key
// from this browser.
export function PrivateChatSettings() {
  const keys = useKeys()
  const [panel, setPanel] = useState(null)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState('')
  const [fresh, setFresh] = useState(null)

  if (!keys || keys.status === 'off' || keys.plain) return null

  async function run(fn) {
    setBusy(true)
    setError('')
    setDone('')
    try {
      await fn()
    } catch (e) {
      setError(e.message || "That didn't work. Try again.")
    }
    setBusy(false)
  }

  const open = (name) => {
    setPanel((p) => (p === name ? null : name))
    setError('')
    setDone('')
  }

  return (
    <section className="card" style={{ gap: 10 }} aria-labelledby="private-chats">
      <h2 id="private-chats" className="settings-title">
        Private chats
      </h2>
      <HideStrongLanguage />
      <p className="muted" style={{ margin: 0, fontSize: 14 }}>
        Your messages and photos are end to end encrypted. Only you and the person you're chatting with can read them. If you report a chat, the last 5 messages
        the other person sent, and your replies between them, go to CourtLink with your report.
      </p>
      {keys.status === 'locked' ? (
        <p style={{ margin: 0 }}>
          This device doesn't have your chat key yet. <Link to="/inbox">Open your Inbox</Link> to set it up.
        </p>
      ) : keys.status !== 'ready' ? (
        <p className="muted" style={{ margin: 0 }}>
          Setting up…
        </p>
      ) : (
        <>
          <div className="settings-actions">
            <button type="button" className="btn btn-secondary" aria-expanded={panel === 'link'} onClick={() => open('link')}>
              Link a device
            </button>
            <button type="button" className="btn btn-secondary" aria-expanded={panel === 'recovery'} onClick={() => open('recovery')}>
              New recovery key
            </button>
            <button type="button" className="btn-text btn-quiet-danger" aria-expanded={panel === 'forget'} onClick={() => open('forget')}>
              Remove from this device
            </button>
          </div>
          {panel === 'link' && (
            <form
              className="unlock-step"
              onSubmit={(e) => {
                e.preventDefault()
                run(async () => {
                  await keys.approveLink(code)
                  setCode('')
                  setDone('Done. Your other device can open your chats now.')
                })
              }}
            >
              <p style={{ margin: 0, fontSize: 14 }}>
                On the new phone or computer, log in and open your Inbox, then choose Use a device I'm logged in on. Type the code it shows here.
              </p>
              <div className="field">
                <label htmlFor="link-code-input">Code from the new device</label>
                <input
                  id="link-code-input"
                  autoComplete="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  placeholder="ABCDE FGHIJ"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                />
              </div>
              <button type="submit" className="btn btn-primary" disabled={busy || code.replace(/[^A-Za-z0-9]/g, '').length !== 10}>
                {busy ? 'Linking…' : 'Link this device'}
              </button>
            </form>
          )}
          {panel === 'recovery' &&
            (fresh ? (
              <RecoveryKeyCard
                recovery={fresh}
                savedLabel="Done"
                onSaved={() => {
                  setFresh(null)
                  setPanel(null)
                }}
              />
            ) : (
              <div className="unlock-step">
                <p style={{ margin: 0, fontSize: 14 }}>A new recovery key replaces your old one, which stops working. Make one if you've lost the old key.</p>
                <button type="button" className="btn btn-primary" disabled={busy} onClick={() => run(async () => setFresh(await keys.makeRecoveryKey()))}>
                  {busy ? 'Making…' : 'Make a new recovery key'}
                </button>
              </div>
            ))}
          {panel === 'forget' && (
            <div className="unlock-step">
              <p style={{ margin: 0, fontSize: 14 }}>
                Do this on a shared computer. Your chats stay on your account, but this browser won't be able to open them until you link it or use your recovery
                key.
              </p>
              <button type="button" className="btn btn-danger" disabled={busy} onClick={() => run(keys.forgetDevice)}>
                Remove my chat key from this browser
              </button>
            </div>
          )}
        </>
      )}
      {done && (
        <p className="field-help" role="status" style={{ margin: 0 }}>
          {done}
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
