import { Link, Navigate, useNavigate } from 'react-router-dom'
import { useAuth } from '../lib/auth.jsx'
import { useData } from '../lib/data.jsx'
import { ageFrom } from '../lib/dates.js'
import { useTitle } from '../lib/useTitle.js'
import ProfileCard from '../components/ProfileCard.jsx'

// Your own profile, plus the private details only you can see.
export default function Profile() {
  useTitle('Your profile')
  const auth = useAuth()
  const { cities } = useData()
  const navigate = useNavigate()

  if (!auth.ready) return null
  if (!auth.user) {
    return (
      <div className="page page-narrow">
        <h1 className="page-title">Your profile</h1>
        <div className="card" style={{ gap: 10 }}>
          <p className="muted">Log in to see and edit your player profile.</p>
          <Link className="btn btn-primary" to="/login?next=%2Fprofile">
            Log in
          </Link>
          <Link className="btn btn-secondary" to="/signup">
            Create a free account
          </Link>
        </div>
      </div>
    )
  }
  if (auth.profileLoading && !auth.profile) return <div className="page"><div className="skeleton" /></div>
  if (!auth.profile) return <Navigate to="/" replace />

  const priv = auth.privateProfile
  const age = priv?.date_of_birth ? ageFrom(priv.date_of_birth) : null
  const homeCity = cities.find((c) => c.id === priv?.home_city)

  return (
    <div className="page">
      <h1 className="page-title">Your profile</h1>

      {auth.profile.account_status === 'pending_parent' && (
        <p className="note-warm">
          Your account is waiting for a parent or guardian to approve it. Until then you can browse games and courts. Parent approval is being built next.
        </p>
      )}

      <ProfileCard profile={auth.profile} />

      <div className="card private-card">
        <span className="label">Only you can see this</span>
        <p>
          <strong>Email:</strong> {auth.user.email}
        </p>
        <p>
          <strong>Age group:</strong> {age === null ? 'Unknown' : age < 18 ? 'Under 18 (teen account)' : '18 and over'}
        </p>
        <p>
          <strong>Home area:</strong> {homeCity ? `${priv.home_area ? priv.home_area + ', ' : ''}${homeCity.name}` : 'Not set'}
        </p>
      </div>

      <Link className="btn btn-primary" to="/profile/edit">
        Edit profile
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
    </div>
  )
}
