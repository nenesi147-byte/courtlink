import { Chip } from '../components/Controls.jsx'
import { useTheme } from '../lib/theme.jsx'
import { useTitle } from '../lib/useTitle.js'

export default function Settings() {
  const { theme, setTheme } = useTheme()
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

      <section className="card" style={{ gap: 6 }}>
        <h2 style={{ margin: 0, fontSize: 16 }}>Coming with accounts</h2>
        <p className="muted">Notifications, your default search area, blocked players, and account options like changing your password or deleting your account.</p>
      </section>
    </div>
  )
}
