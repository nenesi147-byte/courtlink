import { Link } from 'react-router-dom'
import { useTitle } from '../lib/useTitle.js'

export default function NotFound({ what = 'page' }) {
  useTitle('Not found')
  return (
    <div className="page">
      <h1 className="page-title">We couldn't find that {what}</h1>
      <p className="muted">
        {what === 'game'
          ? 'It may have been cancelled or already played, or it may be for adults only. There are more games on Explore.'
          : 'It may have been removed, or the link may be wrong.'}
      </p>
      <Link className="btn btn-primary" to="/" style={{ alignSelf: 'flex-start' }}>
        Back to Explore
      </Link>
    </div>
  )
}
