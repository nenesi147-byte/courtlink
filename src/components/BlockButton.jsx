import { useState } from 'react'
import { useBlocks } from '../lib/blocks.jsx'
import { friendlyDbError } from '../lib/inbox.jsx'

// Block or unblock one player, with a confirm step before blocking.
export default function BlockButton({ playerId, name, compact = false }) {
  const blocks = useBlocks()
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const blocked = blocks.isBlocked(playerId)
  const size = compact ? 'btn btn-secondary btn-small' : 'btn btn-secondary'

  async function run(action) {
    setBusy(true)
    setError('')
    try {
      await action(playerId)
      setConfirming(false)
    } catch (e) {
      setError(friendlyDbError(e, "That didn't go through. Try again."))
    }
    setBusy(false)
  }

  if (blocked) {
    return (
      <div className="block-box">
        <button type="button" className={size} onClick={() => run(blocks.unblock)} disabled={busy}>
          {busy ? 'Unblocking…' : `Unblock ${name}`}
        </button>
        {error && <p className="form-error">{error}</p>}
      </div>
    )
  }
  return (
    <div className="block-box">
      {!confirming ? (
        <button type="button" className={`${size} btn-quiet-danger`} onClick={() => setConfirming(true)}>
          Block {name}
        </button>
      ) : (
        <div className="confirm-row" role="group" aria-label={`Confirm blocking ${name}`}>
          <p>
            Block {name}? Neither of you can message the other or ask to join the other's games, and any waiting requests between you are closed. They
            aren't told. You can unblock them in Settings.
          </p>
          <button type="button" className="btn btn-danger" onClick={() => run(blocks.block)} disabled={busy}>
            {busy ? 'Blocking…' : `Yes, block ${name}`}
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => setConfirming(false)} disabled={busy}>
            Cancel
          </button>
        </div>
      )}
      {error && <p className="form-error">{error}</p>}
    </div>
  )
}
