import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useAuth } from '../lib/auth.jsx'
import { closeWelcome, setWelcomeOpen, welcomeClosed } from '../lib/welcome.js'
import { Sheet } from './Controls.jsx'

// Pages where the welcome message would get in the way: logging in, signing up, and the legal pages.
const QUIET = ['/login', '/signup', '/forgot-password', '/reset-password', '/parent-approval', '/finish-signup', '/terms', '/privacy', '/rules']

// What the message says, tied to the page someone landed on. Most people arrive from a shared game.
function wordsFor(pathname) {
  if (pathname.startsWith('/games/')) {
    return {
      title: 'Want to play in this game?',
      body: 'Create a free account to ask to join, message the organizer and get a reminder before it starts.',
    }
  }
  if (pathname.startsWith('/courts/') && pathname !== '/courts/new') {
    return {
      title: 'Play at this court?',
      body: 'Create a free account to join games here, post your own and message other players.',
    }
  }
  return {
    title: 'Welcome to CourtLink',
    body: 'Find pickup basketball games and courts near you. A free account lets you join games, post your own and message other players.',
  }
}

// Shown once to visitors who aren't logged in. It never blocks the site: anyone can look around
// first, and they only need an account to take part.
export default function Welcome() {
  const auth = useAuth()
  const { pathname, search } = useLocation()
  const [closed, setClosed] = useState(welcomeClosed)
  const show = auth.ready && !auth.user && !closed && !QUIET.some((p) => pathname === p || pathname.startsWith(`${p}/`))

  // Someone who was logged in during this visit already knows CourtLink, even after logging out.
  useEffect(() => {
    if (auth.user) {
      closeWelcome()
      setClosed(true)
    }
  }, [auth.user])

  useEffect(() => {
    setWelcomeOpen(show)
    return () => setWelcomeOpen(false)
  }, [show])

  if (!show) return null
  const close = () => {
    closeWelcome()
    setClosed(true)
  }
  const next = encodeURIComponent(pathname + search)
  const words = wordsFor(pathname)
  return (
    <Sheet title={words.title} onClose={close}>
      <div className="welcome">
        <p style={{ margin: 0 }}>{words.body}</p>
        <Link to={`/signup?next=${next}`} className="btn btn-primary" onClick={close}>
          Create a free account
        </Link>
        <Link to={`/login?next=${next}`} className="btn btn-secondary" onClick={close}>
          Log in
        </Link>
        <button type="button" className="btn-text" onClick={close}>
          Look around first
        </button>
        <p className="muted" style={{ margin: 0, fontSize: 13, textAlign: 'center' }}>
          Anyone can browse games and courts. You only need an account to take part.
        </p>
      </div>
    </Sheet>
  )
}
