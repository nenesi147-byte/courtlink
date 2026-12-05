import { useEffect } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigationType } from 'react-router-dom'
import { useTheme } from '../lib/theme.jsx'
import { useAuth } from '../lib/auth.jsx'
import { useInbox } from '../lib/inbox.jsx'
import { initialsOf } from './ProfileCard.jsx'
import StorageNotice from './StorageNotice.jsx'
import TermsGate from './TermsGate.jsx'
import FinishGuard from './FinishGuard.jsx'
import ErrorBoundary from './ErrorBoundary.jsx'
import { prefetchMapWhenIdle } from './SafeMap.jsx'
import { ChatIcon, Logo, MoonIcon, PersonIcon, PinIcon, PlusIcon, SearchIcon, SettingsIcon, SunIcon } from './Icons.jsx'

const DESKTOP_LINKS = [
  { to: '/', label: 'Explore', end: true },
  { to: '/create', label: 'Create a game' },
  { to: '/inbox', label: 'Inbox' },
]

const PHONE_LINKS = [
  { to: '/', label: 'Explore', icon: SearchIcon, end: true },
  { to: '/map', label: 'Map', icon: PinIcon },
  { to: '/create', label: 'Create', icon: PlusIcon },
  { to: '/inbox', label: 'Inbox', icon: ChatIcon },
  { to: '/profile', label: 'Profile', icon: PersonIcon },
]

export default function Layout() {
  const { theme, setTheme } = useTheme()
  const auth = useAuth()
  useEffect(() => prefetchMapWhenIdle(), [])
  const inbox = useInbox()
  const unread = inbox?.unreadCount || 0
  const badge = (to) =>
    to === '/inbox' && unread > 0 ? (
      <span className="nav-badge">
        {unread > 9 ? '9+' : unread}
        <span className="visually-hidden"> unread {unread === 1 ? 'chat' : 'chats'}</span>
      </span>
    ) : null
  const dark = theme === 'dark'
  const { pathname } = useLocation()
  const navigationType = useNavigationType()

  // A new page starts at the top. Going back keeps the browser's own scroll position.
  useEffect(() => {
    if (navigationType !== 'POP') window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
  }, [pathname, navigationType])

  return (
    <div className="app">
      <header className="topbar">
        <Link to="/" className="brand" aria-label="CourtLink home">
          <Logo />
          <span>CourtLink</span>
        </Link>
        <nav className="topnav" aria-label="Main">
          {DESKTOP_LINKS.map((link) => (
            <NavLink key={link.to} to={link.to} end={link.end} className={({ isActive }) => (isActive ? 'active' : '')}>
              {link.label}
              {badge(link.to)}
            </NavLink>
          ))}
        </nav>
        <div className="spacer" />
        <button type="button" className="icon-btn" onClick={() => setTheme(dark ? 'light' : 'dark')} aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}>
          {dark ? <SunIcon /> : <MoonIcon />}
        </button>
        <Link to="/settings" className="icon-btn" aria-label="Settings">
          <SettingsIcon />
        </Link>
        {auth.user ? (
          <Link to="/profile" className="icon-btn avatar-btn" aria-label="Your profile">
            {auth.profile ? initialsOf(auth.profile.display_name) : <PersonIcon width={20} height={20} />}
          </Link>
        ) : (
          auth.ready && (
            <Link to="/login" className="btn btn-primary login-btn">
              Log in
            </Link>
          )
        )}
      </header>

      <main className="main">
        <ErrorBoundary resetKey={pathname}>
          <FinishGuard>
            <Outlet />
          </FinishGuard>
        </ErrorBoundary>
      </main>

      <StorageNotice />
      <TermsGate />

      <nav className="bottomnav" aria-label="Main">
        {PHONE_LINKS.map(({ to, label, icon: Icon, end }) => (
          <NavLink key={to} to={to} end={end} className={({ isActive }) => (isActive ? 'active' : '')}>
            <span className="nav-icon">
              <Icon />
              {badge(to)}
            </span>
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  )
}
