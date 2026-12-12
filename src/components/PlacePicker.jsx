import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { useData } from '../lib/data.jsx'
import { DESKTOP, useMediaQuery } from '../lib/useMediaQuery.js'
import { escapeUsed } from '../lib/escape.js'
import { CloseIcon } from './Icons.jsx'

// Choose a place: country, then state (or province, region...), then optionally a city.
// Desktop shows three columns side by side; phones show one list at a time with a Back button.
//
// value: { country, region, city }. mode 'browse' allows a whole country; mode 'form' needs a state.

export function pluralLabel(label = 'Region') {
  if (/[^aeiou]y$/i.test(label)) return label.slice(0, -1) + 'ies'
  if (/(sh|ch|s)$/i.test(label)) return label + 'es'
  return label + 's'
}

function useCounts(courts) {
  return useMemo(() => {
    const by = { country: new Map(), region: new Map(), city: new Map() }
    for (const c of courts) {
      by.country.set(c.country, (by.country.get(c.country) || 0) + 1)
      by.region.set(c.region, (by.region.get(c.region) || 0) + 1)
      if (c.city) by.city.set(c.city, (by.city.get(c.city) || 0) + 1)
    }
    return by
  }, [courts])
}

function countText(n) {
  return n ? `${n} ${n === 1 ? 'court' : 'courts'}` : ''
}

const matches = (name, q) =>
  name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .includes(q.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim())

export function placeText(data, { country, region, city }) {
  const c = data.countryByCode(country)
  const r = region ? data.regionById(region) : null
  const ci = city ? data.cityById(city) : null
  return [ci?.name, r?.name, c?.name].filter(Boolean)
}

export default function PlacePicker({ value, onChange, mode = 'browse', id, label = 'Place', invalid = false }) {
  const data = useData()
  const [open, setOpen] = useState(false)
  const country = data.countryByCode(value.country)
  const region = value.region ? data.regionById(value.region) : null
  const city = value.city ? data.cityById(value.city) : null

  // Names of a saved state or city may not be loaded yet.
  useEffect(() => {
    if (value.region && !region) data.loadRegion(value.region).catch(() => {})
    if (value.city && !city) data.loadCity(value.city).catch(() => {})
  }, [value.region, value.city, region, city, data])

  let text
  if (!country) text = 'Choose a country'
  else if (city) text = `${city.name}, ${region?.name || ''}`
  else if (region) text = mode === 'form' ? region.name : `All of ${region.name}`
  else text = mode === 'form' ? `Choose a ${country.regionLabel.toLowerCase()}` : `All of ${country.name}`

  return (
    <>
      <button
        type="button"
        id={id}
        className="place-field"
        aria-haspopup="dialog"
        aria-invalid={invalid || undefined}
        aria-label={`${label}: ${country ? `${text}, ${country.name}` : text}. Change`}
        onClick={() => setOpen(true)}
      >
        <span className="place-flag" aria-hidden="true">
          {country?.flag || '🌍'}
        </span>
        <span className="place-text">
          <span className="place-main">{text}</span>
          {country && (region || city || mode === 'form') && <span className="place-sub">{country.name}</span>}
        </span>
        <span className="place-change" aria-hidden="true">
          Change
        </span>
      </button>
      {open && (
        <PlacePanel
          value={value}
          mode={mode}
          title={label}
          onClose={() => setOpen(false)}
          onPick={(next) => {
            setOpen(false)
            onChange(next)
          }}
        />
      )}
    </>
  )
}

function PlacePanel({ value, mode, title, onClose, onPick }) {
  const data = useData()
  const isDesktop = useMediaQuery(DESKTOP)
  const titleId = useId()
  const panel = useRef(null)
  const closeRef = useRef(onClose)
  const counts = useCounts(data.courts)
  const [country, setCountry] = useState(value.country || '')
  const [region, setRegion] = useState(value.region || '')
  const [step, setStep] = useState(value.region ? 'city' : value.country ? 'region' : 'country')
  const [qCountry, setQCountry] = useState('')
  const [qRegion, setQRegion] = useState('')
  const [failed, setFailed] = useState('')

  useEffect(() => {
    closeRef.current = onClose
  })

  // Focus the panel, stop the page behind from scrolling, close on Escape, and give focus back on close.
  useEffect(() => {
    const opener = document.activeElement
    const onKey = (e) => {
      if (e.key !== 'Escape') return
      escapeUsed(e)
      closeRef.current()
    }
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    document.addEventListener('keydown', onKey)
    panel.current?.focus()
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = previous
      if (opener && typeof opener.focus === 'function') opener.focus()
    }
  }, [])

  useEffect(() => {
    if (!country) return
    setFailed('')
    data.loadRegions(country).catch(() => setFailed('regions'))
  }, [country]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!region) return
    setFailed('')
    data.loadCities(region).catch(() => setFailed('cities'))
  }, [region]) // eslint-disable-line react-hooks/exhaustive-deps

  const countryInfo = data.countryByCode(country)
  const regionInfo = region ? data.regionById(region) : null
  const regionWord = countryInfo?.regionLabel || 'Region'
  const regions = country ? data.regionsOf(country) : null
  const cities = region ? data.citiesOf(region) : null

  const countryList = data.countries.filter((c) => !qCountry.trim() || matches(c.name, qCountry))
  const regionList = (regions || []).filter((r) => !qRegion.trim() || matches(r.name, qRegion))
  const cityList = (cities || []).slice().sort((a, b) => b.population - a.population || a.name.localeCompare(b.name))

  function pickCountry(code) {
    setCountry(code)
    setRegion('')
    setQRegion('')
    setStep('region')
  }
  function pickRegion(id) {
    setRegion(id)
    setStep('city')
  }

  const countryColumn = (
    <div className="place-col" aria-labelledby={`${titleId}-c`}>
      <h3 id={`${titleId}-c`} className="place-col-title">
        Country
      </h3>
      <input
        className="text-input place-search"
        type="search"
        placeholder="Search countries"
        aria-label="Search countries"
        value={qCountry}
        onChange={(e) => setQCountry(e.target.value)}
      />
      <ul className="place-list">
        {countryList.map((c) => (
          <li key={c.code}>
            <button type="button" className="place-item" aria-current={c.code === country ? 'true' : undefined} onClick={() => pickCountry(c.code)}>
              <span className="place-item-flag" aria-hidden="true">
                {c.flag}
              </span>
              <span className="place-item-name">{c.name}</span>
              <span className="place-item-count">{countText(counts.country.get(c.code))}</span>
              <span className="place-item-go" aria-hidden="true">
                ›
              </span>
            </button>
          </li>
        ))}
        {countryList.length === 0 && <li className="place-empty">No country matches "{qCountry}".</li>}
      </ul>
    </div>
  )

  const regionColumn = countryInfo ? (
    <div className="place-col" aria-labelledby={`${titleId}-r`}>
      <h3 id={`${titleId}-r`} className="place-col-title">
        {pluralLabel(regionWord)} in {countryInfo.name}
      </h3>
      <input
        className="text-input place-search"
        type="search"
        placeholder={`Search ${pluralLabel(regionWord).toLowerCase()}`}
        aria-label={`Search ${pluralLabel(regionWord).toLowerCase()}`}
        value={qRegion}
        onChange={(e) => setQRegion(e.target.value)}
      />
      <ul className="place-list">
        {mode === 'browse' && !qRegion.trim() && (
          <li>
            <button type="button" className="place-item place-item-all" onClick={() => onPick({ country, region: '', city: '' })}>
              <span className="place-item-name">All of {countryInfo.name}</span>
              <span className="place-item-count">{countText(counts.country.get(country))}</span>
            </button>
          </li>
        )}
        {regions === null && failed !== 'regions' && <li className="place-empty">Loading…</li>}
        {failed === 'regions' && (
          <li className="place-empty">
            Couldn't load the list.{' '}
            <button type="button" className="btn-text" onClick={() => pickCountry(country)}>
              Try again
            </button>
          </li>
        )}
        {regionList.map((r) => (
          <li key={r.id}>
            <button type="button" className="place-item" aria-current={r.id === region ? 'true' : undefined} onClick={() => pickRegion(r.id)}>
              <span className="place-item-name">{r.name}</span>
              <span className="place-item-count">{countText(counts.region.get(r.id))}</span>
              <span className="place-item-go" aria-hidden="true">
                ›
              </span>
            </button>
          </li>
        ))}
        {regions && regionList.length === 0 && qRegion.trim() && <li className="place-empty">Nothing matches "{qRegion}".</li>}
      </ul>
    </div>
  ) : (
    <div className="place-col place-col-hint">
      <p className="muted">Pick a country first.</p>
    </div>
  )

  const cityColumn = regionInfo ? (
    <div className="place-col" aria-labelledby={`${titleId}-t`}>
      <h3 id={`${titleId}-t`} className="place-col-title">
        Cities in {regionInfo.name}
        <span className="place-optional">optional</span>
      </h3>
      <ul className="place-list">
        <li>
          <button type="button" className="place-item place-item-all" onClick={() => onPick({ country, region, city: '' })}>
            <span className="place-item-name">{mode === 'browse' ? `All of ${regionInfo.name}` : `Somewhere else in ${regionInfo.name}`}</span>
            <span className="place-item-count">{mode === 'browse' ? countText(counts.region.get(region)) : ''}</span>
          </button>
        </li>
        {cities === null && failed !== 'cities' && <li className="place-empty">Loading…</li>}
        {failed === 'cities' && (
          <li className="place-empty">
            Couldn't load the list.{' '}
            <button type="button" className="btn-text" onClick={() => pickRegion(region)}>
              Try again
            </button>
          </li>
        )}
        {cityList.map((c) => (
          <li key={c.id}>
            <button type="button" className="place-item" aria-current={c.id === value.city ? 'true' : undefined} onClick={() => onPick({ country, region, city: c.id })}>
              <span className="place-item-name">{c.name}</span>
              <span className="place-item-count">{countText(counts.city.get(c.id))}</span>
            </button>
          </li>
        ))}
        {cities && cityList.length === 0 && <li className="place-empty">No cities listed for {regionInfo.name} yet.</li>}
      </ul>
    </div>
  ) : (
    <div className="place-col place-col-hint">
      <p className="muted">{countryInfo ? `Pick a ${regionWord.toLowerCase()} to see its cities.` : ''}</p>
    </div>
  )

  let phoneBody = countryColumn
  let back = null
  if (step === 'region' && countryInfo) {
    phoneBody = regionColumn
    back = { label: 'Countries', to: 'country' }
  } else if (step === 'city' && regionInfo) {
    phoneBody = cityColumn
    back = { label: pluralLabel(regionWord), to: 'region' }
  }

  return (
    <div className="sheet-scrim" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sheet place-sheet" role="dialog" aria-modal="true" aria-labelledby={titleId} ref={panel} tabIndex={-1}>
        <div className="sheet-head">
          <h2 id={titleId}>{title}</h2>
          <button type="button" className="icon-btn" aria-label="Close" onClick={onClose}>
            <CloseIcon />
          </button>
        </div>
        {isDesktop ? (
          <div className="place-cols">
            {countryColumn}
            {regionColumn}
            {cityColumn}
          </div>
        ) : (
          <>
            {back && (
              <button type="button" className="btn-text place-back" onClick={() => setStep(back.to)}>
                ‹ {back.label}
              </button>
            )}
            {phoneBody}
          </>
        )}
      </div>
    </div>
  )
}
