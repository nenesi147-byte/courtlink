import { Link, useNavigate } from 'react-router-dom'
import { Chip } from '../components/Controls.jsx'
import { useTheme } from '../lib/theme.jsx'
import { useAuth } from '../lib/auth.jsx'
import { useTitle } from '../lib/useTitle.js'

export default function Settings() {
  const { theme, setTheme } = useTheme()
  const auth = useAuth()
  const navigate = useNavigate()
  useTitle('Settings')
  return (
    <div className="page">
      <h1 className="page-title">Settings</h1>

      <section className="card" style={{ gap: 10 }} aria-labelledby="appearance">
        <h2 id="appearance" style={{ margin: 0, fontSize: 16 }}>
          Appearance
        </h2>
        <div className="chip-row">
          <Chip on={theme === 'light'} onClick={() => setTheme('light')}>
            Light
          </Chip>
          <Chip on={theme === 'dark'} onClick={() => setTheme('dark')}>
            Dark
          </Chip>
        </div>
        <p className="muted" style={{ fontSize: 13 }}>
          Saved on this device.
        </p>
      </section>

      <section className="card" style={{ gap: 10 }} aria-labelledby="account">
        <h2 id="account" style={{ margin: 0, fontSize: 16 }}>
          Account
        </h2>
        {auth.user ? (
          <>
            <p className="muted">Logged in as {auth.user.email}</p>
            <Link className="btn btn-secondary" to="/profile/edit">
              Edit profile and home area
            </Link>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={async () => {
                await auth.signOut()
                navigate('/')
              }}
            >
              Log out
            </button>
          </>
        ) : (
          <>
            <p className="muted">You're browsing without an account.</p>
            <Link className="btn btn-primary" to="/login?next=%2Fsettings">
              Log in
            </Link>
          </>
        )}
      </section>

      <section className="card" style={{ gap: 6 }}>
        <h2 style={{ margin: 0, fontSize: 16 }}>Coming soon</h2>
        <p className="muted">Notifications, blocked players, changing your password and deleting your account.</p>
      </section>

      <Link to="/rules" className="btn-text" style={{ alignSelf: 'flex-start', padding: 0 }}>
        Community rules
      </Link>
    </div>
  )
}
