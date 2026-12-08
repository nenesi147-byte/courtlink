import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useAuth } from '../lib/auth.jsx'
import { supabase } from '../lib/supabase.js'
import { Sheet } from './Controls.jsx'

// Pages where a pop up would get in the way of finishing something.
const QUIET = ['/login', '/signup', '/forgot-password', '/reset-password', '/parent-approval', '/finish-signup']

// Shown once to someone who has just been made an admin, the next time they open CourtLink logged in.
// The database remembers whether they've seen it (`admin_welcome`), so it follows them to any phone or
// browser, and it's only marked as seen when they close it.
export default function AdminWelcome() {
  const auth = useAuth()
  const { pathname } = useLocation()
  const [owed, setOwed] = useState(false)
  const me = auth.user?.id || null

  useEffect(() => {
    setOwed(false)
    if (!me || !auth.isAdmin) return
    let stop = false
    supabase.rpc('admin_welcome').then(({ data }) => {
      if (!stop && data === true) setOwed(true)
    })
    return () => {
      stop = true
    }
  }, [me, auth.isAdmin])

  if (!owed || QUIET.some((p) => pathname === p || pathname.startsWith(`${p}/`))) return null
  const close = () => {
    setOwed(false)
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
