import { useEffect, useId, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../lib/auth.jsx'
import Avatar from './Avatar.jsx'
import { ComputerIcon, EditIcon, FeedbackIcon, KeyboardIcon, LogOutIcon, PersonIcon, SettingsIcon, ShieldIcon } from './Icons.jsx'
import { promptInstall, useInstall } from '../lib/install.js'
import { escapeUsed } from '../lib/escape.js'
import { useShortcuts } from '../lib/shortcuts.jsx'

// Desktop only: the button in the top bar that opens your profile, settings and log out.
// Phones use the Profile tab in the bottom bar instead.
export default function AccountMenu() {
  const auth = useAuth()
  const install = useInstall()
  const shortcuts = useShortcuts()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [open, setOpen] = useState(false)
  const wrap = useRef(null)
  const button = useRef(null)
  const menuId = useId()

  // Close on a new page, a click elsewhere, or Escape (which also returns focus to the button).
  useEffect(() => setOpen(false), [pathname])
  useEffect(() => {
    if (!open) return
    const onPointer = (e) => {
      if (!wrap.current?.contains(e.target)) setOpen(false)
    }
    const onKey = (e) => {
      if (e.key === 'Escape') {
        escapeUsed(e)
        setOpen(false)
        button.current?.focus()
      }
    }
    document.addEventListener('pointerdown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  if (!auth.ready) return null
  const signedIn = Boolean(auth.user)
  const name = auth.profile?.display_name

  async function logOut() {
    setOpen(false)
    await auth.signOut()
    navigate('/')
  }

  return (
    <div className="account-menu desktop-only" ref={wrap}>
      <button
        ref={button}
        type="button"
        className={signedIn ? 'icon-btn avatar-btn' : 'icon-btn'}
        aria-label={signedIn ? 'Your account' : 'Settings and account'}
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((o) => !o)}
      >
        {signedIn && auth.profile ? (
          <Avatar id={auth.profile.id} name={name} photo={auth.profile.photo_path ?? null} teen={auth.isTeen} className="avatar-in-btn" />
        ) : (
          <PersonIcon width={20} height={20} />
        )}
      </button>
      {open && (
        <div id={menuId} className="account-menu-panel card">
          {signedIn && (
            <div className="account-menu-head">
              <strong>{name || 'Your account'}</strong>
              <span className="muted">{auth.user.email}</span>
            </div>
          )}
          <nav aria-label="Account">
            {signedIn && auth.profile && (
              <Link to="/profile" className="account-menu-item">
                <PersonIcon width={20} height={20} />
                Your profile
              </Link>
            )}
            {signedIn && auth.profile && (
              <Link to="/profile/edit" className="account-menu-item">
                <EditIcon />
                Edit profile
              </Link>
            )}
            <Link to="/settings" className="account-menu-item">
              <SettingsIcon />
              Settings
            </Link>
            {signedIn && auth.profile && pathname !== '/feedback' && (
              <Link to="/feedback" state={{ from: pathname }} className="account-menu-item">
                <FeedbackIcon />
                Send feedback
              </Link>
            )}
            {auth.isAdmin && (
              <Link to="/admin/reports" className="account-menu-item">
                <ShieldIcon />
                Admin review
              </Link>
            )}
            {shortcuts.available && (
              <button
                type="button"
                className="account-menu-item"
                onClick={() => {
                  setOpen(false)
                  shortcuts.showList()
                }}
              >
                <KeyboardIcon />
                Keyboard shortcuts
              </button>
            )}
            {install.canPrompt && (
              <button
                type="button"
                className="account-menu-item"
                onClick={() => {
                  setOpen(false)
                  promptInstall()
                }}
              >
                <ComputerIcon />
                Install CourtLink
              </button>
            )}
          </nav>
          <div className="account-menu-foot">
            {signedIn ? (
              <button type="button" className="account-menu-item" onClick={logOut}>
                <LogOutIcon />
                Log out
              </button>
            ) : (
              <Link to="/signup" className="account-menu-item">
                <PersonIcon width={20} height={20} />
                Create a free account
              </Link>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
