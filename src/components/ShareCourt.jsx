import { useState } from 'react'

// Share a court, for example a pioneer inviting their WhatsApp group to join it on CourtLink.
export default function ShareCourt({ court, place, hasPioneer }) {
  const [open, setOpen] = useState(false)
  const [copied, setCopied] = useState(false)
  const url = `${window.location.origin}/courts/${court.id}${hasPioneer ? '?join=1' : ''}`
  const where = [court.area, place].filter(Boolean).join(', ')
  const text = hasPioneer
    ? `Join ${court.name} (${where}) on CourtLink. See our games and ask to join the court:`
    : `${court.name} (${where}) on CourtLink. See pickup games there:`
  const canShareSheet = typeof navigator !== 'undefined' && typeof navigator.share === 'function'

  async function shareSheet() {
    try {
      await navigator.share({ title: `${court.name} on CourtLink`, text, url })
    } catch {
      // Closing the share sheet isn't an error worth showing.
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
    } catch {
      document.getElementById(`court-link-${court.id}`)?.select()
    }
  }

  return (
    <div className="share-box">
      <button type="button" className="btn btn-secondary" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        {hasPioneer ? 'Invite players to this court' : 'Share this court'}
      </button>
      {open && (
        <div className="share-panel" role="group" aria-label="Share this court">
          <p className="field-help" style={{ margin: 0 }}>
            {hasPioneer
              ? 'The link opens this court. New players create a free account, then ask to join, and the pioneer approves them.'
              : 'The link opens this court and its upcoming games.'}
          </p>
          <div className="share-actions">
            {canShareSheet && (
              <button type="button" className="btn btn-secondary btn-small" onClick={shareSheet}>
                Share…
              </button>
            )}
            <a className="btn btn-secondary btn-small" href={`https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`} target="_blank" rel="noreferrer">
              WhatsApp
            </a>
            <button type="button" className="btn btn-secondary btn-small" onClick={copy}>
              {copied ? 'Link copied' : 'Copy link'}
            </button>
          </div>
          <label htmlFor={`court-link-${court.id}`} className="visually-hidden">
            Court link
          </label>
          <input id={`court-link-${court.id}`} className="text-input" readOnly value={url} onFocus={(e) => e.target.select()} />
          {copied && (
            <span className="visually-hidden" role="status">
              Link copied
            </span>
          )}
        </div>
      )}
    </div>
  )
}
