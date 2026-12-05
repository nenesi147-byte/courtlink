import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase.js'

const TILES = [
  ['players', 'Players'],
  ['upcoming_games', 'Upcoming games'],
  ['court_members', 'Court members'],
  ['pioneers', 'Pioneers'],
  ['open_reports', 'Open reports'],
  ['open_claims', 'Claims waiting'],
]

const DETAILS = [
  ['adults', 'Adults'],
  ['teens', 'Teens'],
  ['teens_waiting', 'Teens waiting for a parent'],
  ['google', 'Signed in with Google'],
  ['unfinished', 'Google sign-ins not finished'],
  ['suspended', 'Suspended'],
]

const COLUMNS = [
  ['players', 'New players'],
  ['games', 'Games posted'],
  ['requests', 'Join requests'],
  ['accepted', 'Accepted'],
  ['members', 'Joined a court'],
  ['messages', 'Messages'],
  ['reports', 'Reports'],
]

function weekLabel(iso) {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })
}

// Launch numbers for admins: where CourtLink stands now, and what happened each week.
export default function NumbersTab() {
  const [state, setState] = useState({ loading: true, data: null, error: '' })

  useEffect(() => {
    supabase.rpc('admin_stats').then(({ data, error }) => setState({ loading: false, data: data || null, error: error ? "The numbers didn't load. Try again." : '' }))
  }, [])

  if (state.loading) return <div className="skeleton" />
  if (state.error) return <p className="form-error">{state.error}</p>
  const { totals, weeks } = state.data
  const thisWeek = weeks[0]

  return (
    <>
      <div className="stat-grid">
        {TILES.map(([key, label]) => (
          <div key={key} className="stat-tile">
            <span className="stat-value">{totals[key]}</span>
            <span className="stat-label">{label}</span>
          </div>
        ))}
      </div>
      <p className="muted" style={{ margin: 0, fontSize: 14 }}>
        This week so far: {thisWeek.players} new {thisWeek.players === 1 ? 'player' : 'players'}, {thisWeek.games}{' '}
        {thisWeek.games === 1 ? 'game' : 'games'} posted, {thisWeek.accepted} {thisWeek.accepted === 1 ? 'player' : 'players'} accepted into games.
      </p>
      <dl className="stat-details card">
        {DETAILS.map(([key, label]) => (
          <div key={key}>
            <dt>{label}</dt>
            <dd>{totals[key]}</dd>
          </div>
        ))}
      </dl>
      <h2 style={{ margin: '6px 0 0', fontSize: 18 }}>Each week</h2>
      <div className="table-wrap card">
        <table className="stat-table">
          <caption className="visually-hidden">Counts for each of the last 8 weeks, newest first</caption>
          <thead>
            <tr>
              <th scope="col">Week of</th>
              {COLUMNS.map(([key, label]) => (
                <th key={key} scope="col">
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {weeks.map((w) => (
              <tr key={w.week}>
                <th scope="row">{weekLabel(w.week)}</th>
                {COLUMNS.map(([key]) => (
                  <td key={key}>{w[key]}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="muted" style={{ margin: 0, fontSize: 13 }}>
        Weeks start on Monday (UTC). Messages count chat messages players typed, not automatic ones.
      </p>
    </>
  )
}
