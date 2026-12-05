import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useData } from '../lib/data.jsx'
import DataGate from '../components/DataGate.jsx'
import { countCourtFilters, countGameFilters, filterCourts, filterGames, findCourtsByName, inPlace, inSearchArea } from '../lib/filters.js'
import { addCourtLink, placeView } from '../lib/placeView.js'
import { useSearch } from '../lib/search.jsx'
import { useBlocks } from '../lib/blocks.jsx'
import { DESKTOP, useMediaQuery } from '../lib/useMediaQuery.js'
import SearchArea from '../components/SearchArea.jsx'
import { InstallTip } from '../components/Install.jsx'
import FilterPanel from '../components/FilterPanel.jsx'
import { CourtCard, GameCard } from '../components/Cards.jsx'
import { Sheet } from '../components/Controls.jsx'
import { FilterIcon, SearchIcon } from '../components/Icons.jsx'
import SafeMap from '../components/SafeMap.jsx'
import { useTitle } from '../lib/useTitle.js'

export default function Explore() {
  useTitle('Explore')
  return (
    <DataGate>
      <ExploreReady />
    </DataGate>
  )
}

function ExploreReady() {
  const data = useData()
  const { courtById } = data
  const upcomingCount = useCallback((courtId) => data.upcomingGamesAt(courtId).length, [data])
  const search = useSearch()
  const blocks = useBlocks()
  const isDesktop = useMediaQuery(DESKTOP)
  const [showFilters, setShowFilters] = useState(false)
  const [pick, setPick] = useState(null)
  const [params, setParams] = useSearchParams()
  const query = params.get('name') || ''
  const setQuery = (value) =>
    setParams(
      (p) => {
        const next = new URLSearchParams(p)
        if (value) next.set('name', value)
        else next.delete('name')
        return next
      },
      { replace: true }
    )

  // A link that already has a court search in it opens on the Courts list.
  useEffect(() => {
    if (query && search.tab !== 'courts') search.setTab('courts')
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const view = placeView(data, search.place)
  const placeKey = `${search.country}/${search.region}/${search.city}`

  useEffect(() => setPick(null), [placeKey])

  const games = useMemo(
    () =>
      filterGames(
        data.games.filter((g) => !blocks.isBlocked(g.organizer?.id)),
        courtById,
        { place: search.place, filters: search.gameFilters }
      ),
    [data.games, courtById, search.place, search.gameFilters, blocks]
  )
  const courts = useMemo(
    () => filterCourts(data.courts, upcomingCount, { place: search.place, filters: search.courtFilters }),
    [data.courts, upcomingCount, search.place, search.courtFilters]
  )
  const placeCourts = useMemo(() => data.courts.filter((c) => inPlace(c, search.place)), [data.courts, search.place])
  const placeHasGames = data.games.some((g) => {
    const court = courtById(g.court)
    return court && inPlace(court, search.place) && data.isUpcoming(g)
  })
  const faded = useCallback((court) => !inSearchArea(court, search.place), [search.place])
  const named = useMemo(() => findCourtsByName(data.courts, query, search.place, (c) => data.placeOf(c)?.name), [data, query, search.place])

  const onGames = search.tab === 'games'
  const searching = !onGames && query.trim().length > 0
  const shown = onGames ? games.length : searching ? named.length : courts.length
  const filterCount = onGames ? countGameFilters(search.gameFilters) : countCourtFilters(search.courtFilters)
  const areaText = search.areas.length ? search.areas.join(', ') : view.whole
  const resultLine = searching
    ? `${shown} ${shown === 1 ? 'court matches' : 'courts match'} “${query.trim()}” in all places`
    : `${shown} ${onGames ? (shown === 1 ? 'game' : 'games') : shown === 1 ? 'court' : 'courts'} in ${areaText}`
  const pickedCourt = pick ? courtById(pick) : null

  return (
    <div className="explore">
      <aside className="explore-filters" aria-label="Filters">
        <h2 style={{ margin: '0 0 16px', fontSize: 18 }}>{onGames ? 'Filter games' : 'Filter courts'}</h2>
        <FilterPanel />
      </aside>

      <section className="explore-list" aria-label="Results">
        <InstallTip />
        <SearchArea />
        <div className="segmented" role="group" aria-label="Show">
          <button type="button" aria-pressed={onGames} onClick={() => search.setTab('games')}>
            Games
          </button>
          <button type="button" aria-pressed={!onGames} onClick={() => search.setTab('courts')}>
            Courts
          </button>
        </div>
        {!onGames && (
          <div className="court-search" role="search">
            <SearchIcon />
            <label htmlFor="court-name-search" className="visually-hidden">
              Find a court by name
            </label>
            <input
              id="court-name-search"
              type="search"
              placeholder="Find a court by name"
              autoComplete="off"
              enterKeyHint="search"
              maxLength={80}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
            />
            {query && (
              <button type="button" className="court-search-clear" aria-label="Clear search" onClick={() => setQuery('')}>
                ×
              </button>
            )}
          </div>
        )}
        <div className="result-row">
          <p className="muted" aria-live="polite">
            {resultLine}
          </p>
          {!searching && (
            <button type="button" className="btn btn-secondary filter-btn phone-only" onClick={() => setShowFilters(true)}>
              <FilterIcon />
              {filterCount ? `Filters (${filterCount})` : 'Filters'}
            </button>
          )}
        </div>

        {onGames && games.map((game) => <GameCard key={game.id} game={game} />)}
        {onGames && games.length === 0 && (
          <div className="empty">
            {placeHasGames ? (
              'No games match. Try another area or fewer filters.'
            ) : (
              <>
                No games in {view.name} yet. <Link to="/create">Post the first one</Link>
              </>
            )}
          </div>
        )}

        {searching && named.map((court) => <CourtCard key={court.id} court={court} upcoming={upcomingCount(court.id)} />)}
        {searching && named.length === 0 && <p className="empty">No court matches “{query.trim()}”. Check the spelling, or try one word from its name.</p>}
        {!onGames && !searching && courts.map((court) => <CourtCard key={court.id} court={court} upcoming={upcomingCount(court.id)} />)}
        {!onGames && !searching && courts.length === 0 && (
          <p className="empty">{placeCourts.length ? 'No courts match. Try another area or fewer filters.' : `No courts listed in ${view.name} yet.`}</p>
        )}
        {!onGames && (
          <Link className="btn btn-secondary add-court-link" to={addCourtLink(search.place)}>
            Know a court that's missing? Add it
          </Link>
        )}
      </section>

      {isDesktop && (
        <div className="explore-map">
          <div className="map-box">
            <SafeMap courts={placeCourts} {...view.map} selectedId={pick} onSelect={setPick} faded={faded} />
            <span className="map-label">
              {view.name}
              {search.areas.length ? ` · ${search.areas.join(', ')}` : ''}
            </span>
            {pickedCourt && (
              <div className="card map-pick">
                <span className="card-title">{pickedCourt.name}</span>
                <span className="card-sub">
                  {pickedCourt.area} · {pickedCourt.type} · {pickedCourt.cost}
                </span>
                <Link className="btn btn-primary" to={`/courts/${pickedCourt.id}`}>
                  View court
                </Link>
              </div>
            )}
          </div>
        </div>
      )}

      {showFilters && !isDesktop && (
        <Sheet title={onGames ? 'Filter games' : 'Filter courts'} onClose={() => setShowFilters(false)}>
          <FilterPanel />
          <button type="button" className="btn btn-primary" onClick={() => setShowFilters(false)}>
            Show {shown} {shown === 1 ? 'result' : 'results'}
          </button>
        </Sheet>
      )}
    </div>
  )
}
