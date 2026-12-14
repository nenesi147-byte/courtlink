import { useState } from 'react'
import { Link } from 'react-router-dom'
import { gameLink, shareText } from '../lib/share.js'
import { useAuth } from '../lib/auth.jsx'
import { useInbox } from '../lib/inbox.jsx'
import { useKeys } from '../lib/keys.jsx'
import { SendGameSheet } from './MessageSheets.jsx'

// Share a game with friends: one of your CourtLink chats, the phone's own share sheet,
// WhatsApp, or a link to copy.
// The link opens the game listing; joining still goes through the usual checks.
// For a private game, only its organizer gets this, and the words say the link is the way in.
export default function ShareGame({ game, court, city, prominent = false, privateGame = false }) {
  const [open, setOpen] = useState(false)
  const [copied, setCopied] = useState(false)
  const [sending, setSending] = useState(false)
  const [sentTo, setSentTo] = useState(0)
  const auth = useAuth()
  const inbox = useInbox()
  const keys = useKeys()
  // Chats are end to end encrypted, so this device needs its chat key to send in one.
  const canChat = Boolean(auth.user) && !auth.isTeen && Boolean(keys?.ready) && (inbox?.chats || []).some((c) => !c.waiting)
  const url = gameLink(game.id)
  const text = shareText(game, court, city)
  const canShareSheet = typeof navigator !== 'undefined' && typeof navigator.share === 'function'

  async function shareSheet() {
    try {
      await navigator.share({ title: `${game.format} at ${court.name}`, text, url })
    } catch {
      // Closing the share sheet isn't an error worth showing.
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
    } catch {
      document.getElementById(`share-link-${game.id}`)?.select()
    }
  }

  return (
    <div className="share-box">
      <button type="button" className={prominent ? 'btn btn-primary' : 'btn btn-secondary'} aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        {privateGame ? 'Send the link' : 'Share this game'}
      </button>
      {open && (
        <div className="share-panel" role="group" aria-label="Share this game">
          <p className="field-help" style={{ margin: 0 }}>
            {privateGame
              ? "This game is private: only people with this link can open it. To join, they ask you, like anyone else. Anyone you send it to can pass it on, so send it to people you'd play with."
              : "Friends see this game's details. To join, they create a free account and ask the organizer, like anyone else."}
          </p>
          <div className="share-actions">
            {canChat && (
              <button type="button" className="btn btn-secondary btn-small" onClick={() => setSending(true)}>
                Send in a chat
              </button>
            )}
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
          <label htmlFor={`share-link-${game.id}`} className="visually-hidden">
            Game link
          </label>
          <input id={`share-link-${game.id}`} className="text-input" readOnly value={url} onFocus={(e) => e.target.select()} />
          {copied && (
            <span className="visually-hidden" role="status">
              Link copied
            </span>
          )}
          {sentTo > 0 && (
            <p className="field-help" role="status" style={{ margin: 0 }}>
              Sent to {sentTo === 1 ? '1 chat' : `${sentTo} chats`}. <Link to="/inbox">Open Inbox</Link>
            </p>
          )}
        </div>
      )}
      {sending && (
        <SendGameSheet
          game={game}
          onClose={() => setSending(false)}
          onDone={(count) => {
            setSending(false)
            setSentTo(count)
          }}
        />
      )}
    </div>
  )
}
