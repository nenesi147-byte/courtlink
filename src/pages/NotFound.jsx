import { Link } from 'react-router-dom'

export default function NotFound({ what = 'page' }) {
  return (
    <div className="page">
      <h1 className="page-title">We couldn't find that {what}</h1>
      <p className="muted">It may have been removed, or the link may be wrong.</p>
      <Link className="btn btn-primary" to="/" style={{ alignSelf: 'flex-start' }}>
        Back to Explore
      </Link>
    </div>
  )
}
