import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { onStorageChoice, setStorageChoice, storageChoice } from '../lib/storage.js'
import { onWelcomeOpen, welcomeOpen } from '../lib/welcome.js'

// Shown until the person chooses what CourtLink may remember in their browser. It waits while the
// welcome message is open, so there's only one thing to answer at a time.
export default function StorageNotice() {
  const [choice, setChoice] = useState(storageChoice)
  const [welcome, setWelcome] = useState(welcomeOpen)

  useEffect(() => onStorageChoice(setChoice), [])
  useEffect(() => onWelcomeOpen(setWelcome), [])

  if (choice || welcome) return null
  return (
    <section className="storage-notice" aria-label="What CourtLink saves in your browser">
      <p>
        CourtLink saves your login in this browser so you stay signed in, and your chat key so you can read your encrypted chats. If
        you allow it, it also remembers light or dark mode, the last place you searched, and whether you closed the welcome message or
        the home screen tip.
        No ads or tracking. <Link to="/privacy">Privacy notice</Link>
      </p>
      <div className="storage-notice-actions">
        <button type="button" className="btn btn-primary" onClick={() => setStorageChoice('all')}>
          Allow
        </button>
        <button type="button" className="btn btn-secondary" onClick={() => setStorageChoice('essential')}>
          Login only
        </button>
      </div>
    </section>
  )
}
