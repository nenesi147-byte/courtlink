import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { onStorageChoice, setStorageChoice, storageChoice } from '../lib/storage.js'

// Shown until the person chooses what CourtLink may remember in their browser.
export default function StorageNotice() {
  const [choice, setChoice] = useState(storageChoice)

  useEffect(() => onStorageChoice(setChoice), [])

  if (choice) return null
  return (
    <section className="storage-notice" aria-label="What CourtLink saves in your browser">
      <p>
        CourtLink saves your login in this browser so you stay signed in, and your chat key so you can read your encrypted chats. If
        you allow it, it also remembers light or dark mode, the last place you searched, and whether you closed the home screen tip.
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
