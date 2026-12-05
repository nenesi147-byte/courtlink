import { lazy, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useAuth } from '../lib/auth.jsx'
import { useData } from '../lib/data.jsx'
import { useSearch } from '../lib/search.jsx'
import { supabase } from '../lib/supabase.js'
import { friendlyDbError } from '../lib/inbox.jsx'
import PlacePicker from '../components/PlacePicker.jsx'
import { findShortMapLink, formatLocation, looksLikeLink, metresBetween, parseLocation, readShortMapLink } from '../lib/location.js'
import { MAX_PHOTOS_AT_ONCE, PHOTO_ERRORS, deletePhotos, shrinkPhoto, uploadPhotos } from '../lib/photos.js'
import { Chip } from '../components/Controls.jsx'
import { Field, FormError } from '../components/Form.jsx'
import { MapBoundary } from '../components/SafeMap.jsx'
import DataGate from '../components/DataGate.jsx'
import BackButton from '../components/BackButton.jsx'
import NotFound from './NotFound.jsx'
import { useTitle } from '../lib/useTitle.js'

const LocationPicker = lazy(() => import('../components/LocationPicker.jsx'))

const TYPES = ['Outdoor', 'Indoor']
const SIZES = [
  ['Full court', 'Full court'],
  ['Half court', 'Half court'],
  ['Not confirmed', 'Not sure'],
]
const SURFACES = [
  ['Concrete', 'Concrete'],
  ['Asphalt', 'Asphalt'],
  ['Wood', 'Wood'],
  ['Sports tiles', 'Sports tiles'],
  ['Not confirmed', 'Not sure'],
]
const COSTS = [
  ['free', 'Free'],
  ['paid', 'Paid entry'],
  ['unsure', 'Not sure'],
]
const FACILITIES = ['Lights', 'Restrooms', 'Drinking water', 'Parking', 'Seating', 'Changing rooms']
const MAX_FROM_CITY = 80000

// True when a [lng, lat] spot is inside a [west, south, east, north] box, with a little room for edges.
function inBox([lng, lat], [w, s, e, n]) {
  const pad = 0.3
  const lngOk = (lng >= w - pad && lng <= e + pad) || (lng + 360 >= w - pad && lng + 360 <= e + pad)
  return lngOk && lat >= s - pad && lat <= n + pad
}
const SAME_SPOT = 30
const NEARBY = 150

// Signed-in adults only. Shows the right message to everyone else.
function useCourtGate(title, here) {
  const auth = useAuth()

  if (!auth.ready) return null
  if (!auth.user) {
    return (
      <div className="page page-narrow">
        <h1 className="page-title">{title}</h1>
        <div className="card" style={{ gap: 10 }}>
          <p className="muted">Log in to {title === 'Add a court' ? 'add a court. Any adult player can add one.' : 'edit your court.'}</p>
          <Link className="btn btn-primary" to={`/login?next=${here}`}>
            Log in
          </Link>
          <Link className="btn btn-secondary" to={`/signup?next=${here}`}>
            Create a free account
          </Link>
        </div>
      </div>
    )
  }
  if (auth.profileLoading) return <div className="page"><div className="skeleton" /></div>
  if (auth.isTeen || auth.isLocked) {
    return (
      <div className="page page-narrow">
        <h1 className="page-title">{title}</h1>
        <p className="note-warm">
          {auth.isTeen ? 'Adding courts is for players aged 18 and over. You can still find courts on Explore.' : "Your account can't add or edit courts right now."}
        </p>
      </div>
    )
  }
  return null
}

export default function AddCourt() {
  useTitle('Add a court')
  const [params] = useSearchParams()
  const blocked = useCourtGate('Add a court', encodeURIComponent(`/courts/new${params.toString() ? `?${params}` : ''}`))
  const auth = useAuth()
  if (blocked || !auth.ready || !auth.user || auth.profileLoading) return blocked
  return (
    <DataGate>
      <CourtForm />
    </DataGate>
  )
}

export function EditCourt() {
  useTitle('Edit court')
  const { id } = useParams()
  const blocked = useCourtGate('Edit court', encodeURIComponent(`/courts/${id}/edit`))
  const auth = useAuth()
  if (blocked || !auth.ready || !auth.user || auth.profileLoading) return blocked
  return (
    <DataGate>
      <EditCourtLoader id={id} />
    </DataGate>
  )
}

// Loads the court and its contact email, then shows the form filled in.
function EditCourtLoader({ id }) {
  const auth = useAuth()
  const { courtById } = useData()
  const court = courtById(id)
  const [email, setEmail] = useState(undefined)
  useEffect(() => {
    supabase
      .from('court_contacts')
      .select('email')
      .eq('court_id', id)
      .maybeSingle()
      .then(({ data }) => setEmail(data?.email || ''))
  }, [id])
  if (!court) return <NotFound what="court" />
  if (court.addedBy !== auth.user.id) {
    return (
      <div className="page page-narrow">
        <BackButton />
        <h1 className="page-title">Edit court</h1>
        <p className="note-warm">Only the person who added this court can edit it.</p>
      </div>
    )
  }
  if (email === undefined) return <div className="page"><div className="skeleton" /></div>
  return <CourtForm court={court} initialEmail={email} />
}

// Turns a saved court back into form values.
function formFromCourt(court, email) {
  const amount = court.isFree === false ? String(court.cost).replace(/[^0-9]/g, '') : ''
  return {
    place: { country: court.country, region: court.region, city: court.city || '' },
    area: court.area,
    name: court.name,
    note: court.locationNote || '',
    type: court.type === 'Indoor' ? 'Indoor' : 'Outdoor',
    size: court.size,
    surface: court.surface,
    cost: court.isFree === true ? 'free' : court.isFree === false ? 'paid' : 'unsure',
    amount,
    hours: court.hours === 'Not confirmed yet' ? '' : court.hours,
    facilities: court.facilities,
    email: email || '',
    confirm: true,
  }
}

function CourtForm({ court = null, initialEmail = '' }) {
  const editing = Boolean(court)
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const auth = useAuth()
  const data = useData()
  const search = useSearch()
  const fileInput = useRef(null)

  // Start in the place from the link, or the place being searched.
  const startPlace = params.get('country')
    ? { country: params.get('country'), region: params.get('region') || '', city: params.get('city') || '' }
    : { country: search.country, region: search.region, city: search.city }
  const [form, setForm] = useState(() => (editing ? formFromCourt(court, initialEmail) : {
    place: startPlace,
    area: '',
    name: '',
    note: '',
    type: 'Outdoor',
    size: 'Not confirmed',
    surface: 'Not confirmed',
    cost: 'unsure',
    amount: '',
    hours: '',
    facilities: [],
    email: '',
    confirm: false,
  }))
  const [spot, setSpot] = useState(editing ? court.coords : null)
  const [paste, setPaste] = useState('')
  const [pasteError, setPasteError] = useState('')
  const [locating, setLocating] = useState(false)
  const [reading, setReading] = useState(false)
  const [photos, setPhotos] = useState([])
  const [photoError, setPhotoError] = useState('')
  const [readingPhotos, setReadingPhotos] = useState(false)
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [busy, setBusy] = useState('')

  // The search place may still be settling when this page opens; follow it until a country is set.
  useEffect(() => {
    if (!editing && !form.place.country && search.country) {
      setForm((f) => ({ ...f, place: { country: search.country, region: search.region, city: search.city } }))
    }
  }, [editing, form.place.country, search.country, search.region, search.city])
  const city = form.place.city ? data.cityById(form.place.city) : null
  const region = form.place.region ? data.regionById(form.place.region) : null
  const country = data.countryByCode(form.place.country)
  const presetAreas = city?.areas || []
  const cityCourts = useMemo(
    () => data.courts.filter((c) => c.region === form.place.region && c.id !== court?.id),
    [data.courts, form.place.region, court?.id]
  )
  const knownAreas = useMemo(() => [...new Set(cityCourts.map((c) => c.area))].sort(), [cityCourts])
  const mapView = city
    ? { center: city.center, zoom: city.zoom }
    : region
      ? { center: region.center, zoom: 8 }
      : { center: country?.center || [7.49, 9.06], zoom: 5 }
  const nearest = useMemo(() => {
    if (!spot) return null
    let best = null
    for (const c of cityCourts) {
      const d = metresBetween(spot, c.coords)
      if (!best || d < best.d) best = { court: c, d }
    }
    return best
  }, [spot, cityCourts])

  // Free the photo previews when the page closes.
  const previews = useRef([])
  previews.current = photos
  useEffect(() => () => previews.current.forEach((p) => URL.revokeObjectURL(p.preview)), [])

  const set = (key, value) => {
    setForm((f) => ({ ...f, [key]: value }))
    setErrors((e) => ({ ...e, [key]: undefined }))
  }
  const pickSpot = (value) => {
    setSpot(value)
    setPasteError('')
    setErrors((e) => ({ ...e, spot: undefined }))
  }
  const toggleFacility = (name) =>
    set('facilities', form.facilities.includes(name) ? form.facilities.filter((f) => f !== name) : form.facilities.concat(name))

  async function applyPasted() {
    const found = parseLocation(paste)
    if (found) {
      pickSpot(found)
      return
    }
    const short = findShortMapLink(paste)
    if (!short) {
      setPasteError('Paste a Google Maps link, or numbers like 9.06533, 7.49034.')
      return
    }
    setReading(true)
    setPasteError('')
    const spot = await readShortMapLink(short)
    setReading(false)
    if (spot) pickSpot(spot)
    else setPasteError("That link couldn't be read. In Google Maps, press and hold the court until a pin drops, then copy the numbers shown, like 9.06533, 7.49034.")
  }

  function locateMe() {
    if (!navigator.geolocation) {
      setPasteError("This browser can't share a location. Tap the map or paste a link instead.")
      return
    }
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false)
        pickSpot([pos.coords.longitude, pos.coords.latitude])
      },
      () => {
        setLocating(false)
        setPasteError('Location is off or blocked. Tap the map or paste a link instead.')
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    )
  }

  async function pickPhotos(files) {
    setPhotoError('')
    const picked = [...(files || [])]
    if (fileInput.current) fileInput.current.value = ''
    if (!picked.length) return
    const room = MAX_PHOTOS_AT_ONCE - photos.length
    if (picked.length > room) {
      setPhotoError(`You can add ${MAX_PHOTOS_AT_ONCE} photos here. Once the court is listed, other players can add more on its page.`)
      return
    }
    setReadingPhotos(true)
    const added = []
    try {
      for (const file of picked) {
        const blob = await shrinkPhoto(file)
        added.push({ key: crypto.randomUUID(), blob, preview: URL.createObjectURL(blob) })
      }
    } catch (e) {
      added.forEach((p) => URL.revokeObjectURL(p.preview))
      setPhotoError(PHOTO_ERRORS[e.message] || PHOTO_ERRORS.unreadable)
      setReadingPhotos(false)
      return
    }
    setPhotos((list) => [...list, ...added])
    setReadingPhotos(false)
  }

  function dropPhoto(key) {
    setPhotos((list) => {
      const gone = list.find((p) => p.key === key)
      if (gone) URL.revokeObjectURL(gone.preview)
      return list.filter((p) => p.key !== key)
    })
  }

  function validate() {
    const e = {}
    const name = form.name.trim()
    if (!region) e.place = `Pick the ${(country?.regionLabel || 'state').toLowerCase()} the court is in.`
    if (presetAreas.length && !presetAreas.includes(form.area)) e.area = 'Pick the area the court is in.'
    else if (!presetAreas.length && (form.area.trim().length < 2 || form.area.trim().length > 60)) e.area = 'Add the neighbourhood or area the court is in.'
    else if (looksLikeLink(form.area)) e.area = "Use the neighbourhood's name here, not a link."
    if (!spot) e.spot = 'Tap the map where the court is, or paste its location.'
    else if (city && metresBetween(spot, city.center) > MAX_FROM_CITY) e.spot = `That spot is far from ${city.name}. Check the pin.`
    else if (!city && region && !inBox(spot, region.bbox)) e.spot = `That spot is outside ${region.name}. Check the pin.`
    else if (nearest && nearest.d < SAME_SPOT) e.spot = `This spot is already listed as "${nearest.court.name}".`
    if (name.length < 2 || name.length > 80) e.name = 'Give the court a name between 2 and 80 characters.'
    else if (looksLikeLink(name)) e.name = "Use the court's name here, not a link. Paste map links in the location box above."
    if (form.cost === 'paid' && !(Number(form.amount) >= 1)) e.amount = 'Enter the entry cost.'
    if (form.email.trim() && !/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(form.email.trim())) e.email = 'Enter a valid email, or leave it empty.'
    if (!form.confirm) e.confirm = 'Please confirm this is a real court people can use.'
    return e
  }

  async function submit(ev) {
    ev.preventDefault()
    if (readingPhotos) return
    setFormError('')
    const e = validate()
    setErrors(e)
    if (Object.keys(e).length) {
      document.querySelector('[aria-invalid="true"], .field-error')?.scrollIntoView({ block: 'center', behavior: 'smooth' })
      return
    }

    let photoPaths = []
    if (!editing && photos.length) {
      setBusy(photos.length === 1 ? 'Uploading photo…' : `Uploading ${photos.length} photos…`)
      try {
        photoPaths = await uploadPhotos(auth.user.id, photos.map((p) => p.blob))
      } catch {
        setBusy('')
        setFormError("The photos didn't upload. Try again, or remove them and add the court without photos.")
        return
      }
    }

    setBusy(editing ? 'Saving…' : 'Adding court…')
    const fields = {
      p_area: form.area.trim(),
      p_name: form.name.trim(),
      p_lat: spot[1],
      p_lng: spot[0],
      p_location_note: form.note.trim() || null,
      p_court_type: form.type,
      p_cost_kind: form.cost,
      p_cost_amount: form.cost === 'paid' ? Math.round(Number(form.amount)) : null,
      p_size: form.size,
      p_surface: form.surface,
      p_hours: form.hours.trim() || null,
      p_facilities: form.facilities,
      p_photo_path: null,
      p_contact_email: form.email.trim() || null,
    }
    const { data: result, error } = editing
      ? await supabase.rpc('update_court', { ...fields, p_court_id: court.id, p_remove_photo: false })
      : await supabase.rpc('add_court', { ...fields, p_city_id: form.place.city || null, p_region_id: form.place.region, p_photo_paths: photoPaths })
    if (error) {
      await deletePhotos(photoPaths)
      setBusy('')
      setFormError(friendlyDbError(error, editing ? "Your changes weren't saved. Try again." : "The court wasn't added. Try again."))
      return
    }
    if (editing) {
      await data.reload()
      navigate(`/courts/${court.id}?edited=1`, { replace: true })
      return
    }
    await data.reload()
    navigate(params.get('next') === 'create' ? `/create?court=${result}` : `/courts/${result}?added=1`, { replace: true })
  }

  const err = (key) => (errors[key] ? <span className="field-error">{errors[key]}</span> : null)

  return (
    <div className="page page-narrow">
      <BackButton />
      <h1 className="page-title">{editing ? 'Edit court' : 'Add a court'}</h1>
      <p className="muted" style={{ marginTop: -6 }}>
        {editing
          ? 'Changes show on CourtLink as soon as you save.'
          : "Add a court so players can find it and post games there. Only add places anyone can use or book, never someone's home."}
      </p>

      <form className="card form" onSubmit={submit} noValidate>
        <h2 className="form-section">Where is it?</h2>
        <div className="field">
          <span className="label" id="court-place-label">
            Country, {(country?.regionLabel || 'state').toLowerCase()} and city
          </span>
          {editing ? (
            <p style={{ margin: 0 }}>
              {[city?.name, region?.name, country?.name].filter(Boolean).join(', ')}
              <span className="field-help" style={{ display: 'block' }}>
                A court can't move to another place.
              </span>
            </p>
          ) : (
            <PlacePicker
              label="Where the court is"
              mode="form"
              invalid={Boolean(errors.place)}
              value={form.place}
              onChange={(next) => {
                set('place', next)
                set('area', '')
                setSpot(null)
                setErrors((e) => ({ ...e, place: undefined }))
              }}
            />
          )}
          {!editing && <span className="field-help">The city is optional. If yours isn't listed, pick the {(country?.regionLabel || 'state').toLowerCase()} only.</span>}
          {err('place')}
        </div>

        {presetAreas.length ? (
          <Field label="Area" error={errors.area}>
            {(p) => (
              <select {...p} value={form.area} onChange={(e) => set('area', e.target.value)}>
                <option value="">Choose an area</option>
                {presetAreas.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>
            )}
          </Field>
        ) : (
          <Field label="Neighbourhood or area" help="The part of town players know it by, like Midtown or Wuse II." error={errors.area}>
            {(p) => (
              <>
                <input {...p} list="known-areas" maxLength={60} value={form.area} onChange={(e) => set('area', e.target.value)} />
                <datalist id="known-areas">
                  {knownAreas.map((a) => (
                    <option key={a} value={a} />
                  ))}
                </datalist>
              </>
            )}
          </Field>
        )}

        <div className="filter-group" role="group" aria-labelledby="spot-label">
          <span className="label" id="spot-label">
            Court location
          </span>
          <p className="field-help" style={{ margin: 0 }}>
            Tap the map on the court itself, then drag the pin to adjust. Grey dots are courts already on CourtLink.
          </p>
          <div className="map-box picker-box">
            <MapBoundary hint="Paste the court's location below instead.">
              <LocationPicker center={mapView.center} zoom={mapView.zoom} value={spot} onChange={pickSpot} otherCourts={cityCourts} />
            </MapBoundary>
          </div>
          {spot ? (
            <p className="spot-line" role="status">
              Pin set at {formatLocation(spot)}.{' '}
              <a href={`https://www.google.com/maps/search/?api=1&query=${spot[1]},${spot[0]}`} target="_blank" rel="noreferrer">
                Check it on Google Maps
              </a>
              <button type="button" className="btn-text" onClick={() => setSpot(null)}>
                Clear pin
              </button>
            </p>
          ) : null}
          {spot && nearest && nearest.d >= SAME_SPOT && nearest.d < NEARBY && (
            <p className="note-warm">
              {nearest.court.name} is about {Math.round(nearest.d)} m away. Make sure this is a different court.
            </p>
          )}
          {err('spot')}

          <div className="paste-row">
            <label htmlFor="paste-location" className="visually-hidden">
              Paste a location
            </label>
            <input
              id="paste-location"
              className="text-input"
              value={paste}
              placeholder="Or paste a Google Maps link or 9.06533, 7.49034"
              onChange={(e) => {
                setPaste(e.target.value)
                setPasteError('')
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  applyPasted()
                }
              }}
            />
            <button type="button" className="btn btn-secondary" onClick={applyPasted} disabled={!paste.trim() || reading}>
              {reading ? 'Reading…' : 'Use this'}
            </button>
          </div>
          <button type="button" className="btn-text" style={{ alignSelf: 'flex-start', padding: 0 }} onClick={locateMe} disabled={locating}>
            {locating ? 'Finding you…' : "I'm at the court now: use my location"}
          </button>
          <p className="field-help" style={{ margin: 0 }}>
            Optional. Your location is only used to place the pin, and it's not saved anywhere else.
          </p>
          {pasteError && <span className="field-error">{pasteError}</span>}
        </div>

        <Field label="Directions or landmark (optional)" help="For example: Behind the mall car park, next to the tennis courts.">
          {(p) => <textarea {...p} rows={2} maxLength={200} value={form.note} onChange={(e) => set('note', e.target.value)} />}
        </Field>

        <h2 className="form-section">About the court</h2>
        <Field label="Court name" help="The name players use, like Jabi Lake Park Court." error={errors.name}>
          {(p) => <input {...p} maxLength={80} value={form.name} onChange={(e) => set('name', e.target.value)} />}
        </Field>

        <ChipChoice label="Indoor or outdoor" options={TYPES.map((t) => [t, t])} value={form.type} onPick={(v) => set('type', v)} />
        <ChipChoice label="Court size" options={SIZES} value={form.size} onPick={(v) => set('size', v)} />
        <ChipChoice label="Surface" options={SURFACES} value={form.surface} onPick={(v) => set('surface', v)} />
        <ChipChoice label="Cost to play" options={COSTS} value={form.cost} onPick={(v) => set('cost', v)} />
        {form.cost === 'paid' && (
          <Field label={`Entry cost (${country?.currency || ''})`} error={errors.amount}>
            {(p) => <input {...p} type="number" inputMode="numeric" min={1} value={form.amount} onChange={(e) => set('amount', e.target.value)} />}
          </Field>
        )}

        <Field label="Opening hours (optional)" help="For example: 6 AM to 10 PM, or Open all day.">
          {(p) => <input {...p} maxLength={60} value={form.hours} onChange={(e) => set('hours', e.target.value)} />}
        </Field>

        <div className="filter-group" role="group" aria-label="Facilities">
          <span className="label">Facilities (pick any)</span>
          <div className="chip-row">
            {FACILITIES.map((f) => (
              <Chip key={f} on={form.facilities.includes(f)} onClick={() => toggleFacility(f)}>
                {f}
              </Chip>
            ))}
          </div>
        </div>

        <h2 className="form-section">{editing ? 'Photos' : 'Photos (optional)'}</h2>
        {editing ? (
          <p className="field-help" style={{ margin: 0 }}>
            Add or remove photos on the court page.
          </p>
        ) : (
          <>
            <p className="field-help" style={{ margin: 0 }}>
              Up to {MAX_PHOTOS_AT_ONCE} clear photos of the court, without people's faces. They're made smaller before upload, and hidden details like where
              they were taken are removed.
            </p>
            {photos.length > 0 && (
              <div className="photo-grid">
                {photos.map((p, i) => (
                  <div key={p.key} className="photo-grid-item">
                    <img src={p.preview} alt={`Court photo ${i + 1}`} />
                    <button type="button" className="btn btn-secondary btn-small" onClick={() => dropPhoto(p.key)} aria-label={`Remove photo ${i + 1}`}>
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            )}
            {photos.length < MAX_PHOTOS_AT_ONCE && (
              <>
                <input
                  id="court-photo"
                  ref={fileInput}
                  type="file"
                  accept="image/*"
                  multiple
                  className="visually-hidden"
                  disabled={readingPhotos}
                  onChange={(e) => pickPhotos(e.target.files)}
                />
                <label className="btn btn-secondary file-button" htmlFor="court-photo">
                  {readingPhotos ? 'Getting photos ready…' : photos.length ? 'Add more photos' : 'Add photos'}
                </label>
              </>
            )}
          </>
        )}
        {photoError && <span className="field-error">{photoError}</span>}

        <h2 className="form-section">Contact (optional)</h2>
        <Field
          label="Contact email"
          help="For a court manager or booking desk. Signed-in adults can see it. Leave it empty for a public court, and don't use an email you want kept private."
          error={errors.email}
        >
          {(p) => <input {...p} type="email" inputMode="email" autoComplete="off" maxLength={120} value={form.email} onChange={(e) => set('email', e.target.value)} />}
        </Field>

        {!editing && (
          <label className="check">
            <input type="checkbox" checked={form.confirm} onChange={(e) => set('confirm', e.target.checked)} aria-invalid={errors.confirm ? true : undefined} />
            <span>This is a real court that people can use or book. It isn't at someone's home.</span>
          </label>
        )}
        {err('confirm')}

        <FormError>{formError}</FormError>
        <button type="submit" className="btn btn-primary" disabled={Boolean(busy)}>
          {busy || (editing ? 'Save changes' : 'Add court')}
        </button>
      </form>
    </div>
  )
}

function ChipChoice({ label, options, value, onPick }) {
  return (
    <div className="filter-group" role="group" aria-label={label}>
      <span className="label">{label}</span>
      <div className="chip-row">
        {options.map(([v, text]) => (
          <Chip key={v} on={value === v} onClick={() => onPick(v)}>
            {text}
          </Chip>
        ))}
      </div>
    </div>
  )
}
