import { Link, NavLink, Outlet } from 'react-router-dom'
import { useTheme } from '../lib/theme.jsx'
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
  const dark = theme === 'dark'

  return (
    <div className="app">
      <div className="demo-strip">Demo: use made up details</div>

      <header className="topbar">
        <Link to="/" className="brand" aria-label="CourtLink home">
          <Logo />
          <span>CourtLink</span>
        </Link>
        <nav className="topnav" aria-label="Main">
          {DESKTOP_LINKS.map((link) => (
            <NavLink key={link.to} to={link.to} end={link.end} className={({ isActive }) => (isActive ? 'active' : '')}>
              {link.label}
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
        <Link to="/profile" className="icon-btn desktop-only" aria-label="Your profile">
          <PersonIcon width={20} height={20} />
        </Link>
      </header>

      <main className="main">
        <Outlet />
      </main>

      <nav className="bottomnav" aria-label="Main">
        {PHONE_LINKS.map(({ to, label, icon: Icon, end }) => (
          <NavLink key={to} to={to} end={end} className={({ isActive }) => (isActive ? 'active' : '')}>
            <Icon />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  )
}
