import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useData } from '../lib/data.jsx'
import { useAuth } from '../lib/auth.jsx'
import { supabase } from '../lib/supabase.js'
import { friendlyDbError } from '../lib/inbox.jsx'
import { deletePhoto, photoUrl } from '../lib/photos.js'
import DataGate from '../components/DataGate.jsx'
import { sortGames } from '../lib/filters.js'
import { GameCard } from '../components/Cards.jsx'
import BackButton from '../components/BackButton.jsx'
import NotFound from './NotFound.jsx'
import { useTitle } from '../lib/useTitle.js'

const SOURCE_NOTES = {
  OpenStreetMap: 'Location from OpenStreetMap contributors. Cost, hours and surface are not confirmed yet, so check before you go.',
  'Public listing': 'Location from public listings. Cost, hours and surface are not confirmed yet, so check before you go.',
  Sample: 'Sample court with made up details.',
  Player: 'Details come from the player who added this court, so check before you go.',
}

export default function CourtPage() {
  return (
    <DataGate>
      <CourtReady />
    </DataGate>
  )
}

function CourtReady() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const { cityById, courtById, upcomingGamesAt, games: allGames, reload } = useData()
  const auth = useAuth()
  const court = courtById(id)
  const [adder, setAdder] = useState(null)
  const [contact, setContact] = useState(null)
  const [photoFailed, setPhotoFailed] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [removing, setRemoving] = useState(false)
  const [removeError, setRemoveError] = useState('')
  const me = auth.user?.id ?? null
  const adultSignedIn = Boolean(me && auth.profile && !auth.isTeen)

  // Who added the court (shown by name), and its contact email for signed-in adults.
  useEffect(() => {
    setAdder(null)
    if (!court?.addedBy) return
    supabase
      .from('profiles')
      .select('id, display_name')
      .eq('id', court.addedBy)
      .maybeSingle()
      .then(({ data }) => setAdder(data || null))
  }, [court?.addedBy])

  useEffect(() => {
    setContact(null)
    if (!court || !adultSignedIn) return
    supabase
      .from('court_contacts')
      .select('email')
      .eq('court_id', court.id)
      .maybeSingle()
      .then(({ data }) => setContact(data?.email || null))
  }, [court?.id, adultSignedIn]) // eslint-disable-line react-hooks/exhaustive-deps

  useTitle(court ? court.name : 'Court not found')
  if (!court) return <NotFound what="court" />

  const mine = Boolean(me && court.addedBy === me)
  const hasGames = allGames.some((g) => g.court === court.id)
  const picture = court.photoPath && !photoFailed ? photoUrl(court.photoPath) : null

  async function removeCourt() {
    setRemoving(true)
    setRemoveError('')
    const { data: path, error } = await supabase.rpc('remove_court', { p_court_id: court.id })
    if (error) {
      setRemoving(false)
      setRemoveError(friendlyDbError(error, "The court wasn't removed. Try again."))
      return
    }
    await deletePhoto(path)
    await reload()
    navigate('/profile?courtRemoved=1', { replace: true })
  }

  const city = cityById(court.city)
  const manager = court.managerName
  const games = sortGames(upcomingGamesAt(court.id))

  const facts = [
    ['Type', court.typeLabel],
    ['Cost', court.cost],
    ['Court size', court.size],
    ['Surface', court.surface],
    ['Hours', court.hours],
    ['Area', court.area],
  ]

  return (
    <div className="page">
      <BackButton />
      {params.get('edited') === '1' && mine && (
        <p className="note-warm" role="status">
          Your changes are saved.
        </p>
      )}
      {params.get('added') === '1' && mine && (
        <p className="note-warm" role="status">
          Your court is listed. Players in {city?.name} can find it on Explore and post games here.
        </p>
      )}
      {picture ? (
        <div className="court-photo has-photo">
          <img src={picture} alt={`Photo of ${court.name}`} onError={() => setPhotoFailed(true)} />
          <span>Photo added by a player</span>
        </div>
      ) : (
        <div className="court-photo" role="img" aria-label={`No photo of ${court.name} yet`}>
          <svg width="100%" height="100%" viewBox="0 0 342 150" preserveAspectRatio="none" aria-hidden="true">
            <rect x="16" y="16" width="310" height="118" rx="4" fill="none" stroke="#FF6B00" strokeWidth="2.5" />
            <path d="M171 16 V134 M16 45 H66 V105 H16 M326 45 H276 V105 H326" fill="none" stroke="#FF6B00" strokeWidth="2.5" />
            <circle cx="171" cy="75" r="22" fill="none" stroke="#FF6B00" strokeWidth="2.5" />
          </svg>
          <span>No photo yet</span>
        </div>
      )}

      <div>
        <h1 className="page-title" style={{ fontSize: 26 }}>
          {court.name}
        </h1>
        <p className="muted">
          {court.area}, {city?.name}
        </p>
        {court.locationNote && <p style={{ margin: '6px 0 0' }}>{court.locationNote}</p>}
        {!city?.isSample && (
          <a
            className="btn-text"
            style={{ padding: 0, marginTop: 6, display: 'inline-block' }}
            href={`https://www.google.com/maps/search/?api=1&query=${court.coords[1]},${court.coords[0]}`}
            target="_blank"
            rel="noreferrer"
          >
            Get directions
          </a>
        )}
      </div>

      <dl className="facts">
        {facts.map(([k, v]) => (
          <div className="fact" key={k}>
            <dt className="label">{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>

      {court.facilities.length > 0 && (
        <div className="filter-group">
          <span className="label">Facilities</span>
          <div className="chip-row">
            {court.facilities.map((f) => (
              <span key={f} className="pill" style={{ background: 'var(--sf)', border: '1px solid var(--ln2)', padding: '5px 12px', fontSize: 13 }}>
                {f}
              </span>
            ))}
          </div>
        </div>
      )}
      <p className="muted" style={{ fontSize: 13 }}>
        {court.source === 'Player' && (
          <>
            Added by {adder ? <Link to={`/players/${adder.id}`}>{adder.display_name}</Link> : 'a player'}.{' '}
          </>
        )}
        {SOURCE_NOTES[court.source] || SOURCE_NOTES['Public listing']}
      </p>

      {contact && (
        <p className="contact-line">
          <span className="label">Contact</span>
          <a href={`mailto:${contact}`}>{contact}</a>
        </p>
      )}
      {!me && court.source === 'Player' && <p className="muted" style={{ fontSize: 13 }}>Log in to see this court's contact email, if it has one.</p>}

      {manager ? (
        <p className="note-warm">This court has a manager, {manager}.</p>
      ) : (
        <p className="note-dashed">No court manager is on CourtLink yet, so the details above are all CourtLink knows.</p>
      )}

      <h2 style={{ margin: '6px 0 0', fontSize: 18 }}>Upcoming games here</h2>
      {games.map((g) => (
        <GameCard key={g.id} game={g} showCourt={false} />
      ))}
      {games.length === 0 && <p className="muted">No games scheduled here yet.</p>}
      {!city?.isSample && (
        <Link className="btn btn-secondary" to={`/create?court=${court.id}`}>
          Post a game here
        </Link>
      )}

      {mine && (
        <div className="card" style={{ gap: 8 }}>
          <span className="label">You added this court</span>
          <Link className="btn btn-secondary" to={`/courts/${court.id}/edit`}>
            Edit court
          </Link>
          {hasGames ? (
            <p className="muted">Games have been posted here, so it can't be removed.</p>
          ) : !confirming ? (
            <button type="button" className="btn btn-secondary" onClick={() => setConfirming(true)}>
              Remove this court
            </button>
          ) : (
            <div className="confirm-row" role="group" aria-label="Confirm removing">
              <p>Remove this court from CourtLink? Its photo and contact email are deleted too. This can't be undone.</p>
              <button type="button" className="btn btn-danger" onClick={removeCourt} disabled={removing}>
                {removing ? 'Removing…' : 'Yes, remove it'}
              </button>
              <button type="button" className="btn btn-secondary" onClick={() => setConfirming(false)} disabled={removing}>
                Keep it
              </button>
            </div>
          )}
          {removeError && <p className="form-error">{removeError}</p>}
        </div>
      )}
    </div>
  )
}
