import { useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabase.js'
import { useAuth } from '../lib/auth.jsx'
import { friendlyDbError } from '../lib/inbox.jsx'
import {
  MAX_PHOTOS_AT_ONCE,
  MAX_PHOTOS_PER_COURT,
  PHOTO_ERRORS,
  deletePhotos,
  loadCourtPhotos,
  photoUrl,
  shrinkPhotos,
  uploadPhotos,
} from '../lib/photos.js'

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`

// A court's photos. Anyone can look through them. Adults with an active account can add photos,
// and the person who added a photo (or an admin) can remove it.
export default function CourtPhotos({ court }) {
  const auth = useAuth()
  const me = auth.user?.id ?? null
  const canAdd = Boolean(me && auth.profile && !auth.isTeen && auth.profile.account_status === 'active')
  const [photos, setPhotos] = useState(() => (court.photoPath ? [{ id: 'cover', path: court.photoPath }] : []))
  const [loaded, setLoaded] = useState(false)
  const [current, setCurrent] = useState(0)
  const [broken, setBroken] = useState({})
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [note, setNote] = useState('')
  const [confirming, setConfirming] = useState(false)
  const input = useRef(null)
  const touch = useRef(null)

  async function load(goTo) {
    try {
      const list = await loadCourtPhotos(court.id)
      setPhotos(list)
      if (goTo !== undefined) setCurrent(goTo)
    } catch {
      // Keep showing what's already here.
    }
    setLoaded(true)
  }

  useEffect(() => {
    setLoaded(false)
    setCurrent(0)
    setError('')
    setNote('')
    load(0)
  }, [court.id, me]) // eslint-disable-line react-hooks/exhaustive-deps

  const shown = photos.filter((p) => !broken[p.path])
  const index = Math.min(current, Math.max(shown.length - 1, 0))
  const photo = shown[index]
  const room = MAX_PHOTOS_PER_COURT - photos.length
  const go = (step) => {
    setConfirming(false)
    setCurrent((index + step + shown.length) % shown.length)
  }

  async function add(files) {
    setError('')
    setNote('')
    const picked = [...(files || [])]
    if (input.current) input.current.value = ''
    if (!picked.length) return
    if (picked.length > MAX_PHOTOS_AT_ONCE) return setError(`Pick up to ${MAX_PHOTOS_AT_ONCE} photos at a time.`)
    if (picked.length > room) return setError(`This court can hold ${plural(room, 'more photo')}.`)
    setBusy(picked.length === 1 ? 'Getting your photo ready…' : `Getting ${picked.length} photos ready…`)
    let blobs
    try {
      blobs = await shrinkPhotos(picked)
    } catch (e) {
      setBusy('')
      return setError(PHOTO_ERRORS[e.message] || PHOTO_ERRORS.unreadable)
    }
    setBusy(picked.length === 1 ? 'Uploading your photo…' : `Uploading ${picked.length} photos…`)
    let paths
    try {
      paths = await uploadPhotos(me, blobs)
    } catch {
      setBusy('')
      return setError(picked.length === 1 ? "Your photo didn't upload. Try again." : "Your photos didn't upload. Try again.")
    }
    const { error: err } = await supabase.rpc('add_court_photos', { p_court: court.id, p_paths: paths })
    if (err) {
      await deletePhotos(paths)
      setBusy('')
      return setError(friendlyDbError(err, "Your photos weren't added. Try again."))
    }
    const firstNew = photos.length
    await load(firstNew)
    setBusy('')
    setNote(picked.length === 1 ? 'Photo added.' : `${picked.length} photos added.`)
  }

  async function remove() {
    if (!photo) return
    setError('')
    setNote('')
    setBusy('Removing photo…')
    const { error: err } = await supabase.rpc('remove_court_photo', { p_photo: photo.id })
    setConfirming(false)
    if (err) {
      setBusy('')
      return setError(friendlyDbError(err, "The photo wasn't removed. Try again."))
    }
    await load(Math.max(index - (index === shown.length - 1 ? 1 : 0), 0))
    setBusy('')
    setNote('Photo removed.')
  }

  return (
    <section className="court-photos" aria-label="Photos">
      {photo ? (
        <div
          className="court-photo has-photo"
          onTouchStart={(e) => (touch.current = e.touches[0].clientX)}
          onTouchEnd={(e) => {
            const start = touch.current
            touch.current = null
            if (start == null || shown.length < 2) return
            const dx = e.changedTouches[0].clientX - start
            if (Math.abs(dx) > 40) go(dx < 0 ? 1 : -1)
          }}
        >
          <img
            key={photo.path}
            src={photoUrl(photo.path)}
            alt={shown.length > 1 ? `Photo ${index + 1} of ${shown.length} of ${court.name}` : `Photo of ${court.name}`}
            onError={() => setBroken((b) => ({ ...b, [photo.path]: true }))}
          />
          {shown.length > 1 && (
            <>
              <button type="button" className="photo-nav photo-prev" aria-label="Previous photo" onClick={() => go(-1)}>
                ‹
              </button>
              <button type="button" className="photo-nav photo-next" aria-label="Next photo" onClick={() => go(1)}>
                ›
              </button>
            </>
          )}
          <span>{shown.length > 1 ? `${index + 1} of ${shown.length} · Photos added by players` : 'Photo added by a player'}</span>
        </div>
      ) : (
        <div className="court-photo" role="img" aria-label={`No photo of ${court.name} yet`}>
          <svg width="100%" height="100%" viewBox="0 0 342 150" preserveAspectRatio="none" aria-hidden="true">
            <rect x="16" y="16" width="310" height="118" rx="4" fill="none" stroke="#EE6730" strokeWidth="2.5" />
            <path d="M171 16 V134 M16 45 H66 V105 H16 M326 45 H276 V105 H326" fill="none" stroke="#EE6730" strokeWidth="2.5" />
            <circle cx="171" cy="75" r="22" fill="none" stroke="#EE6730" strokeWidth="2.5" />
          </svg>
          <span>No photo yet</span>
        </div>
      )}

      {shown.length > 1 && (
        <div className="photo-thumbs" role="group" aria-label="Choose a photo">
          {shown.map((p, i) => (
            <button
              key={p.id}
              type="button"
              className={i === index ? 'photo-thumb active' : 'photo-thumb'}
              aria-label={`Show photo ${i + 1}`}
              aria-pressed={i === index}
              onClick={() => {
                setConfirming(false)
                setCurrent(i)
              }}
            >
              <img src={photoUrl(p.path)} alt="" loading="lazy" />
            </button>
          ))}
        </div>
      )}

      {loaded && (canAdd || photo?.can_remove) && (
        <div className="photo-tools">
          {canAdd && room > 0 && (
            <>
              <input
                id="court-photos-input"
                ref={input}
                type="file"
                accept="image/*"
                multiple
                className="visually-hidden"
                disabled={Boolean(busy)}
                onChange={(e) => add(e.target.files)}
              />
              <label
                htmlFor="court-photos-input"
                className={busy ? 'btn btn-secondary btn-small file-button is-busy' : 'btn btn-secondary btn-small file-button'}
              >
                {photos.length ? 'Add photos' : 'Add a photo'}
              </label>
            </>
          )}
          {photo?.can_remove && !confirming && (
            <button type="button" className="btn btn-secondary btn-small" disabled={Boolean(busy)} onClick={() => setConfirming(true)}>
              {photo.mine ? 'Remove my photo' : 'Remove this photo'}
            </button>
          )}
        </div>
      )}
      {confirming && photo && (
        <div className="confirm-row" role="group" aria-label="Confirm removing the photo">
          <p>Remove this photo from the court? This can't be undone.</p>
          <button type="button" className="btn btn-danger" disabled={Boolean(busy)} onClick={remove}>
            {busy ? 'Removing…' : 'Yes, remove photo'}
          </button>
          <button type="button" className="btn btn-secondary" disabled={Boolean(busy)} onClick={() => setConfirming(false)}>
            Keep it
          </button>
        </div>
      )}
      {loaded && canAdd && room > 0 && (
        <p className="field-help" style={{ margin: 0 }}>
          Up to {MAX_PHOTOS_AT_ONCE} at a time. Keep people's faces out of them.
        </p>
      )}
      {busy && !confirming && (
        <p className="muted" role="status" style={{ margin: 0 }}>
          {busy}
        </p>
      )}
      {note && !busy && (
        <p className="muted" role="status" style={{ margin: 0 }}>
          {note}
        </p>
      )}
      {error && <p className="form-error">{error}</p>}
    </section>
  )
}
