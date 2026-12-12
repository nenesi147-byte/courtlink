import { useEffect } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate, useNavigationType } from 'react-router-dom'
import { useAuth } from '../lib/auth.jsx'
import { useInbox } from '../lib/inbox.jsx'
import { useSlide } from '../lib/useSlide.js'
import AccountMenu from './AccountMenu.jsx'
import StorageNotice from './StorageNotice.jsx'
import Welcome from './Welcome.jsx'
import AdminWelcome from './AdminWelcome.jsx'
import TermsGate from './TermsGate.jsx'
import FinishGuard from './FinishGuard.jsx'
import ErrorBoundary from './ErrorBoundary.jsx'
import { prefetchMapWhenIdle } from './SafeMap.jsx'
import { ChatIcon, Logo, PersonIcon, PinIcon, PlusIcon, SearchIcon } from './Icons.jsx'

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
  const { pathname } = useLocation()
  const navigationType = useNavigationType()
  const navigate = useNavigate()
  // The bottom bar's highlight sits on the tab you're in, and can be slid along the bar to another one.
  const tab = PHONE_LINKS.findIndex(({ to, end }) => (end ? pathname === to : pathname === to || pathname.startsWith(`${to}/`)))
  const slide = useSlide({ count: PHONE_LINKS.length, chosen: tab, onPick: (i) => navigate(PHONE_LINKS[i].to) })
  // The same on a computer's top bar, with the mouse.
  const topTab = DESKTOP_LINKS.findIndex(({ to, end }) => (end ? pathname === to : pathname === to || pathname.startsWith(`${to}/`)))
  const topSlide = useSlide({ count: DESKTOP_LINKS.length, chosen: topTab, onPick: (i) => navigate(DESKTOP_LINKS[i].to), watch: unread })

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
        <nav ref={topSlide.ref} className={`topnav${topSlide.state}`} aria-label="Main" {...topSlide.handlers}>
          <span className="slide-mark" aria-hidden="true" style={topSlide.markStyle} />
          {DESKTOP_LINKS.map((link, i) => (
            <NavLink
              key={link.to}
              to={link.to}
              end={link.end}
              className={({ isActive }) => (isActive ? 'active' : '')}
              draggable={false}
              data-slide-item=""
              data-on={i === topSlide.shown}
            >
              {link.label}
              {badge(link.to)}
            </NavLink>
          ))}
        </nav>
        <div className="spacer" />
        {/* Phones reach the profile and settings from the Profile tab below; computers use this menu. */}
        <AccountMenu />
        {auth.ready && !auth.user && (
          <Link to="/login" className="btn btn-primary login-btn">
            Log in
          </Link>
        )}
      </header>

      <main className="main">
        <ErrorBoundary resetKey={pathname}>
          <FinishGuard>
            <Outlet />
          </FinishGuard>
        </ErrorBoundary>
      </main>

      <Welcome />
      <AdminWelcome />
      <StorageNotice />
      <TermsGate />

      <nav ref={slide.ref} className={`bottomnav${slide.state}`} aria-label="Main" {...slide.handlers}>
        <span className="slide-mark" aria-hidden="true" style={slide.markStyle} />
        {PHONE_LINKS.map(({ to, label, icon: Icon, end }, i) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) => (isActive ? 'active' : '')}
            draggable={false}
            data-slide-item=""
            data-on={i === slide.shown}
          >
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
