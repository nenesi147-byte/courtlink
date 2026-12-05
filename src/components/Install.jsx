import { useEffect, useState } from 'react'
import { useAuth } from '../lib/auth.jsx'
import { promptInstall, useInstall } from '../lib/install.js'
import { canRemember, onStorageChoice, recallItem, rememberItem } from '../lib/storage.js'
import { Sheet } from './Controls.jsx'
import { CloseIcon, Logo, ShareIcon } from './Icons.jsx'

const TIP_KEY = 'courtlink-install-tip'

// What to call it and what happens on a tap: the browser's own Install where it offers one,
// otherwise a sheet with the steps. Render `sheet` somewhere on the page.
export function useInstallAction() {
  const install = useInstall()
  const [steps, setSteps] = useState(false)
  async function run() {
    if (install.canPrompt) {
      const outcome = await promptInstall()
      if (outcome === 'accepted') rememberItem(TIP_KEY, 'closed')
      if (outcome !== 'unavailable') return
    }
    setSteps(true)
  }
  return {
    ...install,
    label: install.platform === 'other' ? 'Install CourtLink' : 'Add to Home Screen',
    hint: install.platform === 'other' ? 'Opens in its own window, like an app' : 'Opens like an app, straight from your home screen',
    run,
    sheet: steps ? <InstallSteps platform={install.platform} onClose={() => setSteps(false)} /> : null,
  }
}

export function InstallSteps({ platform, onClose }) {
  return (
    <Sheet title="Add CourtLink to your Home Screen" onClose={onClose}>
      {platform === 'ios' ? (
        <ol className="install-steps">
          <li>
            Tap the <strong>Share</strong> button <ShareIcon className="install-steps-glyph" />. In Safari it's at the bottom of the screen, or at the top on iPad.
          </li>
          <li>
            Scroll down and tap <strong>Add to Home Screen</strong>.
          </li>
          <li>
            Tap <strong>Add</strong>. CourtLink appears with your other apps.
          </li>
        </ol>
      ) : (
        <ol className="install-steps">
          <li>
            Open your browser's menu. In Chrome it's the <strong>⋮</strong> at the top right.
          </li>
          <li>
            Tap <strong>Add to Home screen</strong> or <strong>Install app</strong>.
          </li>
          <li>
            Tap <strong>Install</strong>. CourtLink appears with your other apps.
          </li>
        </ol>
      )}
      <p className="muted" style={{ margin: 0 }}>
        It opens full screen like an app, with no app store, and stays up to date by itself.
      </p>
      <button type="button" className="btn btn-primary" onClick={onClose}>
        Got it
      </button>
    </Sheet>
  )
}

// A one-time suggestion on Explore for logged-in players. It only appears when this browser may
// remember that it was closed (the person allowed it in the storage notice), so it never nags.
export function InstallTip() {
  const auth = useAuth()
  const action = useInstallAction()
  const [allowed, setAllowed] = useState(canRemember)
  const [closed, setClosed] = useState(() => recallItem(TIP_KEY) === 'closed')
  useEffect(
    () =>
      onStorageChoice(() => {
        setAllowed(canRemember())
        setClosed(recallItem(TIP_KEY) === 'closed')
      }),
    []
  )

  const close = () => {
    rememberItem(TIP_KEY, 'closed')
    setClosed(true)
  }
  const show = auth.user && auth.profile && allowed && !closed && action.available
  return (
    <>
      {show && (
        <section className="card install-tip" aria-label="Add CourtLink to your home screen">
          <Logo size={34} />
          <div className="install-tip-text">
            <strong>{action.platform === 'other' ? 'Install CourtLink' : 'Add CourtLink to your home screen'}</strong>
            <span className="muted">Opens like an app. No app store needed.</span>
          </div>
          <button type="button" className="btn btn-primary btn-small" onClick={action.run}>
            {action.canPrompt ? 'Install' : 'Show me'}
          </button>
          <button type="button" className="install-tip-close" aria-label="Not now" onClick={close}>
            <CloseIcon />
          </button>
        </section>
      )}
      {action.sheet}
    </>
  )
}
