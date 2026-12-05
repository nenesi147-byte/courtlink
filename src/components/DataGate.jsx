import { useData } from '../lib/data.jsx'

// Shows a loading or error message until the database has answered.
export default function DataGate({ children, inline = false }) {
  const data = useData()
  if (data.ready) return children
  if (data.status === 'error') {
    return (
      <div className={inline ? 'gate gate-inline' : 'page gate'} role="alert">
        <h1 className="page-title">We couldn't reach CourtLink</h1>
        <p className="muted">The database may be waking up after a quiet week, or your connection dropped. Wait a moment and try again.</p>
        <button type="button" className="btn btn-primary" onClick={data.reload} style={{ alignSelf: 'flex-start' }}>
          Try again
        </button>
      </div>
    )
  }
  return (
    <div className={inline ? 'gate gate-inline' : 'page gate'} role="status" aria-live="polite">
      <div className="skeleton" />
      <div className="skeleton" />
      <div className="skeleton" />
      <span className="visually-hidden">Loading</span>
    </div>
  )
}
