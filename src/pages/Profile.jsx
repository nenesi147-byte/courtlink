import { useEffect, useState } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router-dom'
import { supabase } from '../lib/supabase.js'
import { CourtCard, GameCard } from '../components/Cards.jsx'
import { useAuth } from '../lib/auth.jsx'
import { useData, usePlace } from '../lib/data.jsx'
import ParentApprovalStatus from '../components/ParentApprovalStatus.jsx'
import { ageFrom } from '../lib/dates.js'
import { useTitle } from '../lib/useTitle.js'
import ProfileCard from '../components/ProfileCard.jsx'
import MenuList from '../components/MenuList.jsx'
import { ComputerIcon, EditIcon, FeedbackIcon, PhoneIcon, SettingsIcon, ShieldIcon } from '../components/Icons.jsx'
import Credit from '../components/Credit.jsx'
import { useInstallAction } from '../components/Install.jsx'

const ASKED_LABEL = { pending: 'Waiting for the organizer', accepted: "You're in", declined: 'Declined' }

// Your own profile, plus the private details only you can see.
export default function Profile() {
  useTitle('Your profile')
  const auth = useAuth()
  const install = useInstallAction()
  // A computer installs it in its own window, a phone adds it to the home screen: each has its own picture.
  const installBar = install.available && {
    onClick: install.run,
    label: install.label,
    icon: install.platform === 'other' ? ComputerIcon : PhoneIcon,
    hint: install.hint,
  }
  const { games, waitingGames, privateGames, courts, ready, gameById, upcomingGamesAt } = useData()
  const home = usePlace(auth.privateProfile?.home_region, auth.privateProfile?.home_city)
  const [params] = useSearchParams()
  const [asked, setAsked] = useState(null)
  const me = auth.user?.id

  // Games you asked to join that are still waiting or where you're in.
  useEffect(() => {
    if (!me) return
    supabase
      .from('join_requests')
      .select('id, game_id, status')
      .eq('player_id', me)
      .in('status', ['pending', 'accepted', 'declined'])
      .order('updated_at', { ascending: false })
      .limit(30)
      .then(({ data }) => setAsked(data || []))
  }, [me])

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
        <MenuList label="More" items={[{ to: '/settings', label: 'Settings', icon: SettingsIcon, hint: 'Light or dark, what this browser saves, and our rules' }, installBar]} />
        {install.sheet}
      </div>
    )
  }
  if (auth.profileLoading) return <div className="page"><div className="skeleton" /></div>
  if (!auth.profile) return <Navigate to="/" replace />

  const priv = auth.privateProfile
  const age = priv?.date_of_birth ? ageFrom(priv.date_of_birth) : null
  const myGames = [...waitingGames, ...privateGames, ...games].filter((g) => g.organizer?.id === auth.user.id && g.startsAt > new Date()).sort((a, b) => a.startsAt - b.startsAt)
  const canOrganize = !auth.isTeen && !auth.isLocked
  const myCourts = courts.filter((c) => c.addedBy === auth.user.id)

  return (
    <div className="page">
      <h1 className="page-title">Your profile</h1>

      {params.get('courtRemoved') === '1' && (
        <p className="note-warm" role="status">
          Your court was removed.
        </p>
      )}
      {params.get('cancelled') === '1' && (
        <p className="note-warm" role="status">
          Your game was cancelled.
        </p>
      )}

      {auth.profile.account_status === 'pending_parent' && <ParentApprovalStatus />}

      <ProfileCard profile={auth.profile} />

      <MenuList
        label="Your account"
        items={[
          { to: '/profile/edit', label: 'Edit profile', icon: EditIcon, hint: 'Name, positions, bio and home area' },
          { to: '/settings', label: 'Settings', icon: SettingsIcon, hint: 'Notifications, light or dark, password and privacy' },
          { to: '/feedback', label: 'Send feedback', icon: FeedbackIcon, hint: 'Tell us about a problem or an idea' },
          auth.isAdmin && { to: '/admin/reports', label: 'Admin review', icon: ShieldIcon, hint: 'Reports, pioneer claims, feedback, numbers and errors' },
          installBar,
        ]}
      />
      {install.sheet}

      <div className="card private-card">
        <span className="label">Only you can see this</span>
        <p>
          <strong>Email:</strong> {auth.user.email}
        </p>
        <p>
          <strong>Age group:</strong> {age === null ? 'Unknown' : age < 18 ? 'Under 18 (teen account)' : '18 and over'}
        </p>
        <p>
          <strong>Home area:</strong>{' '}
          {priv?.home_region
            ? [priv.home_area, home.city?.name, home.region?.name, home.country?.name].filter(Boolean).join(', ') || 'Loading…'
            : 'Not set'}
        </p>
      </div>

      {canOrganize && (
        <section className="filter-group" aria-labelledby="my-games">
          <h2 id="my-games" style={{ margin: '6px 0 0', fontSize: 18 }}>
            Games you're organizing
          </h2>
          {ready && myGames.map((g) => <GameCard key={g.id} game={g} />)}
          {ready && myGames.length === 0 && <p className="muted">None yet.</p>}
          <Link className="btn btn-secondary" to="/create">
            Create a game
          </Link>
        </section>
      )}

      {asked && asked.some((r) => gameById(r.game_id)) && (
        <section className="filter-group" aria-labelledby="asked-games">
          <h2 id="asked-games" style={{ margin: '6px 0 0', fontSize: 18 }}>
            Games you asked to join
          </h2>
          {asked
            .filter((r) => gameById(r.game_id))
            .map((r) => (
              <div key={r.id} className="asked-game">
                <span className={`pill status-pill status-${r.status}`}>{ASKED_LABEL[r.status]}</span>
                <GameCard game={gameById(r.game_id)} />
              </div>
            ))}
        </section>
      )}

      {canOrganize && (
        <section className="filter-group" aria-labelledby="my-courts">
          <h2 id="my-courts" style={{ margin: '6px 0 0', fontSize: 18 }}>
            Courts you added
          </h2>
          {ready &&
            myCourts.map((c) => (
              <CourtCard key={c.id} court={c} upcoming={upcomingGamesAt(c.id).length} />
            ))}
          {ready && myCourts.length === 0 && <p className="muted">None yet.</p>}
          <Link className="btn btn-secondary" to="/courts/new">
            Add a court
          </Link>
        </section>
      )}

      <Credit />
    </div>
  )
}
