import { COURT_FILTERS, FACILITIES, GAME_FILTERS } from '../lib/filters.js'
import { useSearch } from '../lib/search.jsx'
import { Chip, ChipGroup, Switch } from './Controls.jsx'

// The same filters show in a pop up on phones and in a side column on desktop.
export default function FilterPanel() {
  const search = useSearch()

  if (search.tab === 'games') {
    const f = search.gameFilters
    return (
      <div className="filter-panel">
        {GAME_FILTERS.map((group) => (
          <ChipGroup key={group.key} label={group.label} options={group.options} value={f[group.key]} onPick={(v) => search.setGameFilter(group.key, v)} />
        ))}
        <Switch on={f.openOnly} onChange={(v) => search.setGameFilter('openOnly', v)} label="Only games with open spots" />
        <button type="button" className="btn-text" onClick={search.clearFilters} style={{ alignSelf: 'flex-start' }}>
          Clear filters
        </button>
      </div>
    )
  }

  const f = search.courtFilters
  const toggleFacility = (name) =>
    search.setCourtFilter('facilities', f.facilities.includes(name) ? f.facilities.filter((x) => x !== name) : f.facilities.concat(name))

  return (
    <div className="filter-panel">
      {COURT_FILTERS.map((group) => (
        <ChipGroup key={group.key} label={group.label} options={group.options} value={f[group.key]} onPick={(v) => search.setCourtFilter(group.key, v)} />
      ))}
      <div className="filter-group">
        <span className="label">Facilities</span>
        <div className="chip-row">
          {FACILITIES.map((name) => (
            <Chip key={name} on={f.facilities.includes(name)} onClick={() => toggleFacility(name)}>
              {name}
            </Chip>
          ))}
        </div>
      </div>
      <Switch on={f.upcomingOnly} onChange={(v) => search.setCourtFilter('upcomingOnly', v)} label="Only courts with upcoming games" />
      <button type="button" className="btn-text" onClick={search.clearFilters} style={{ alignSelf: 'flex-start' }}>
        Clear filters
      </button>
    </div>
  )
}
