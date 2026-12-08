import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useAuth } from '../lib/auth.jsx'
import { supabase } from '../lib/supabase.js'
import { Sheet } from './Controls.jsx'

// Pages where a pop up would get in the way of finishing something.
const QUIET = ['/login', '/signup', '/forgot-password', '/reset-password', '/parent-approval', '/finish-signup']

// One time pop ups for one person, shown the next time they open CourtLink logged in.
//
// "You are now an admin" goes to someone who has just been made an admin (`admin_welcome`). After it,
// or by itself, comes any note CourtLink has left for this person (`my_note`), one at a time. The words
// of a note live in the database, not here. The database remembers what's been seen, so a pop up
// follows the person to any phone or browser, and it only counts as seen when they close it.
export default function AdminWelcome() {
  const auth = useAuth()
  const { pathname } = useLocation()
  const [admin, setAdmin] = useState(false)
  const [note, setNote] = useState(null)
  const me = auth.user?.id || null

  useEffect(() => {
    setAdmin(false)
    if (!me || !auth.isAdmin) return
    let stop = false
    supabase.rpc('admin_welcome').then(({ data }) => {
      if (!stop && data === true) setAdmin(true)
    })
    return () => {
      stop = true
    }
  }, [me, auth.isAdmin])

  useEffect(() => {
    setNote(null)
    if (!me) return
    let stop = false
    supabase.rpc('my_note').then(({ data }) => {
      if (!stop && data?.id && data.title && data.body) setNote(data)
    })
    return () => {
      stop = true
    }
  }, [me])

  if (QUIET.some((p) => pathname === p || pathname.startsWith(`${p}/`))) return null

  if (admin) {
    const close = () => {
      setAdmin(false)
      supabase.rpc('admin_welcome', { p_seen: true }).then(() => {})
    }
    return (
      <Sheet title="You are now an admin" onClose={close}>
        <div className="welcome">
          <p style={{ margin: 0 }}>You can now review reports, court pioneer claims and CourtLink's numbers. You'll find Admin review on your profile.</p>
          <Link to="/admin/reports" className="btn btn-primary" onClick={close}>
            Open Admin review
          </Link>
          <button type="button" className="btn-text" onClick={close}>
            Close
          </button>
        </div>
      </Sheet>
    )
  }

  if (note) {
    const close = () => {
      const id = note.id
      setNote(null)
      // Marks this one as seen, then looks for another.
      supabase
        .rpc('my_note_seen', { p_id: id })
        .then(() => supabase.rpc('my_note'))
        .then(({ data }) => {
          if (data?.id && data.id !== id && data.title && data.body) setNote(data)
        })
    }
    return (
      <Sheet title={note.title} onClose={close}>
        <div className="welcome">
          <p style={{ margin: 0, whiteSpace: 'pre-line' }}>{note.body}</p>
          <button type="button" className="btn btn-primary" onClick={close}>
            {note.button || 'Close'}
          </button>
        </div>
      </Sheet>
    )
  }
  return null
}
