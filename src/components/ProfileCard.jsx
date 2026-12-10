import { useState } from 'react'
import { Link } from 'react-router-dom'
import Avatar from './Avatar.jsx'
import PhotoViewer from './PhotoViewer.jsx'
import { useAvatarUrl } from '../lib/avatars.js'

// A player's public profile, as other players see it.

const POSITION_NAMES = { PG: 'Point guard', SG: 'Shooting guard', SF: 'Small forward', PF: 'Power forward', C: 'Center' }

export default function ProfileCard({ profile }) {
  const teen = profile.account_type === 'teen'
  const since = new Date(profile.created_at).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })
  const photo = profile.photo_path ?? null
  const photoUrl = useAvatarUrl({ id: profile.id, given: photo, teen })
  const [viewing, setViewing] = useState(false)
  const picture = <Avatar id={profile.id} name={profile.display_name} photo={photo} teen={teen} size="lg" />
  return (
    <div className="card profile-card">
      <div className="profile-head">
        {photoUrl ? (
          <button type="button" className="avatar-open" aria-label={`Open ${profile.display_name}'s photo`} onClick={() => setViewing(true)}>
            {picture}
          </button>
        ) : (
          picture
        )}
        {viewing && photoUrl && (
          <PhotoViewer urls={[photoUrl]} index={0} title={`${profile.display_name}'s photo`} onIndex={() => {}} onClose={() => setViewing(false)} />
        )}
        <div>
          <h2 className="profile-name">{profile.display_name}</h2>
          {profile.home_court_name && (
            <p className="profile-court">
              Plays at{' '}
              {profile.home_court_id ? <Link to={`/courts/${profile.home_court_id}`}>{profile.home_court_name}</Link> : profile.home_court_name}
            </p>
          )}
          <p className="muted">Member since {since}</p>
        </div>
      </div>

      <div className="filter-group">
        <span className="label">Positions</span>
        {profile.positions?.length ? (
          <div className="chip-row">
            {profile.positions.map((p) => (
              <span key={p} className="pill pill-ink" title={POSITION_NAMES[p]}>
                {POSITION_NAMES[p] || p}
              </span>
            ))}
          </div>
        ) : (
          <p className="muted">Not added yet</p>
        )}
      </div>

      {!teen && (
        <>
          <dl className="facts">
            <div className="fact">
              <dt className="label">Skill level</dt>
              <dd>{profile.skill || 'Not added'}</dd>
            </div>
            <div className="fact">
              <dt className="label">Years playing</dt>
              <dd>{profile.years_playing ?? 'Not added'}</dd>
            </div>
            <div className="fact">
              <dt className="label">Playing style</dt>
              <dd>{profile.play_style?.length ? profile.play_style.join(', ') : 'Not added'}</dd>
            </div>
          </dl>
          {profile.bio && <p>{profile.bio}</p>}
          <p className="muted" style={{ fontSize: 13 }}>
            Skill, style and years are the player's own description. Game stats and ratings come later.
          </p>
        </>
      )}
    </div>
  )
}
