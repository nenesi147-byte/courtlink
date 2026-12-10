import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase.js'
import { useAuth } from '../lib/auth.jsx'
import { useData } from '../lib/data.jsx'
import { friendlyDbError } from '../lib/inbox.jsx'
import { useCleanText } from '../lib/useCleanText.js'
import { Sheet } from './Controls.jsx'
import { Field, FormError } from './Form.jsx'
import PlayerName from './PlayerName.jsx'
import Avatar from './Avatar.jsx'
import ReportButton from './ReportButton.jsx'
import { StarInput, Stars, formatRating, ratingsWord } from './Stars.jsx'

const MAX = 500
const FIRST = 5
const MORE = 10

function day(iso) {
  return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
}

// Ratings and reviews on a court's page: the average, how the stars are spread, your own rating, and what
// other players wrote. Adults with an active account can rate a court once, and change or delete it later.
export default function CourtReviews({ court }) {
  const auth = useAuth()
  const { setCourtRating } = useData()
  const clean = useCleanText()
  const [info, setInfo] = useState(null)
  const [error, setError] = useState('')
  const [writing, setWriting] = useState(false)
  const [shown, setShown] = useState(FIRST)
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState('')
  const me = auth.user?.id ?? null
  const courtId = court.id

  const load = useCallback(async () => {
    const { data, error: err } = await supabase.rpc('list_court_reviews', { p_court: courtId })
    if (err || !data) {
      setError("Ratings didn't load. Try again.")
      return
    }
    setError('')
    setInfo(data)
    // Cards and the top of this page show the court's average, so keep it in step with what was just loaded.
    setCourtRating(courtId, { count: data.count || 0, average: data.average == null ? null : Number(data.average) })
  }, [courtId, setCourtRating])

  useEffect(() => {
    setInfo(null)
    setShown(FIRST)
    setSaved('')
    load()
  }, [load, me])

  async function remove(id, mine) {
    setBusy(true)
    const { error: err } = await supabase.rpc('delete_court_review', { p_review: id })
    setBusy(false)
    setConfirm('')
    if (err) {
      setError(friendlyDbError(err, "That didn't go through. Try again."))
      return
    }
    setSaved(mine ? 'Your rating was deleted.' : 'The review was removed.')
    await load()
  }

  const mine = info?.mine || null
  const reviews = info?.reviews || []
  const most = info ? Math.max(1, ...info.breakdown) : 1

  return (
    <section className="court-reviews" id="reviews" aria-labelledby="reviews-title">
      <h2 id="reviews-title" style={{ margin: '6px 0 0', fontSize: 18 }}>
        Ratings and reviews
      </h2>
      {error && (
        <p className="form-error" role="alert">
          {error}{' '}
          {!info && (
            <button type="button" className="btn-text" style={{ padding: 0 }} onClick={load}>
              Try again
            </button>
          )}
        </p>
      )}
      {!info && !error && <div className="skeleton" style={{ height: 96 }} />}
      {info && (
        <>
          {info.count > 0 ? (
            <div className="card rating-summary">
              <div className="rating-big">
                <strong>{formatRating(info.average)}</strong>
                <Stars value={info.average} size={18} />
                <span className="muted">{ratingsWord(info.count)}</span>
              </div>
              <ol className="rating-bars" aria-label="How players rated it">
                {[5, 4, 3, 2, 1].map((n) => (
                  <li key={n}>
                    <span aria-hidden="true">{n}</span>
                    <span className="rating-bar" aria-hidden="true">
                      <span style={{ width: `${(info.breakdown[n - 1] / most) * 100}%` }} />
                    </span>
                    <span className="muted" aria-hidden="true">
                      {info.breakdown[n - 1]}
                    </span>
                    <span className="visually-hidden">
                      {n === 1 ? '1 star' : `${n} stars`}: {info.breakdown[n - 1]}
                    </span>
                  </li>
                ))}
              </ol>
            </div>
          ) : (
            <p className="muted">No ratings yet.{info.can_review && !mine ? ' Be the first to rate this court.' : ''}</p>
          )}

          {saved && (
            <p className="note-warm" role="status">
              {saved}
            </p>
          )}

          {mine ? (
            <div className="card review review-mine">
              <span className="label">Your rating</span>
              <div className="review-head">
                <Stars value={mine.stars} label={`${mine.stars} out of 5 stars`} />
                <span className="muted">
                  {day(mine.created_at)}
                  {mine.edited && ' · edited'}
                </span>
              </div>
              {mine.comment && <p className="review-text">{mine.comment}</p>}
              {confirm === 'mine' ? (
                <div className="confirm-row" role="group" aria-label="Confirm deleting">
                  <p>Delete your rating of this court?</p>
                  <button type="button" className="btn btn-danger" disabled={busy} onClick={() => remove(mine.id, true)}>
                    {busy ? 'Deleting…' : 'Yes, delete it'}
                  </button>
                  <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => setConfirm('')}>
                    Keep it
                  </button>
                </div>
              ) : (
                <div className="review-actions">
                  <button type="button" className="btn btn-secondary btn-small" onClick={() => setWriting(true)}>
                    Edit
                  </button>
                  <button type="button" className="btn btn-secondary btn-small btn-quiet-danger" onClick={() => setConfirm('mine')}>
                    Delete
                  </button>
                </div>
              )}
            </div>
          ) : info.can_review ? (
            <button type="button" className="btn btn-primary" onClick={() => setWriting(true)}>
              Rate this court
            </button>
          ) : !me ? (
            <Link className="btn btn-secondary" to={`/login?next=${encodeURIComponent(`/courts/${courtId}`)}`}>
              Log in to rate this court
            </Link>
          ) : info.pioneer ? (
            <p className="muted" style={{ fontSize: 14 }}>
              You lead this court, so you can't rate it.
            </p>
          ) : auth.isTeen ? (
            <p className="muted" style={{ fontSize: 14 }}>
              Rating courts is for players aged 18 and over.
            </p>
          ) : null}

          {reviews.length > 0 && (
            <ul className="review-list" aria-label="Reviews from players">
              {reviews.slice(0, shown).map((r) => (
                <li key={r.id} className="card review">
                  <div className="review-head">
                    <span className="person">
                      <Avatar id={r.author_id} name={r.author_name} size="sm" />
                      <PlayerName id={r.author_id} name={r.author_name} courtId={r.author_court_id} courtName={r.author_court_name} />
                    </span>
                    <span className="muted">
                      {day(r.created_at)}
                      {r.edited && ' · edited'}
                    </span>
                  </div>
                  <Stars value={r.stars} label={`${r.stars} out of 5 stars`} />
                  {r.comment && <p className="review-text">{clean(r.comment)}</p>}
                  {(me || r.can_remove) && (
                    <div className="review-actions">
                      {me && <ReportButton kind="review" targetId={r.id} label="Report" describe={`Report the review from ${r.author_name || 'this player'}`} />}
                      {r.can_remove &&
                        (confirm === r.id ? (
                          <span className="admin-actions">
                            <button type="button" className="btn btn-danger btn-small" disabled={busy} onClick={() => remove(r.id, false)}>
                              {busy ? 'Removing…' : 'Yes, remove it'}
                            </button>
                            <button type="button" className="btn btn-secondary btn-small" disabled={busy} onClick={() => setConfirm('')}>
                              Cancel
                            </button>
                          </span>
                        ) : (
                          <button type="button" className="btn-text report-link" onClick={() => setConfirm(r.id)}>
                            Remove as admin
                          </button>
                        ))}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
          {reviews.length > shown && (
            <button type="button" className="btn btn-secondary" onClick={() => setShown((n) => n + MORE)}>
              Show more reviews
            </button>
          )}
        </>
      )}

      {writing && (
        <ReviewForm
          court={court}
          mine={mine}
          onClose={() => setWriting(false)}
          onSaved={async () => {
            setWriting(false)
            setSaved(mine ? 'Your rating was updated.' : 'Thanks. Your rating was posted.')
            await load()
          }}
        />
      )}
    </section>
  )
}

function ReviewForm({ court, mine, onClose, onSaved }) {
  const [stars, setStars] = useState(mine?.stars || 0)
  const [comment, setComment] = useState(mine?.comment || '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const left = MAX - comment.length

  async function submit(e) {
    e.preventDefault()
    if (busy) return
    if (!stars) {
      setError('Choose 1 to 5 stars.')
      return
    }
    setBusy(true)
    setError('')
    const { error: err } = await supabase.rpc('save_court_review', {
      p_court: court.id,
      p_stars: stars,
      p_comment: comment.trim() || null,
    })
    setBusy(false)
    if (err) {
      setError(friendlyDbError(err, "Your rating didn't save. Try again."))
      return
    }
    onSaved()
  }

  return (
    <Sheet title={mine ? 'Edit your rating' : `Rate ${court.name}`} onClose={onClose}>
      <form className="form" onSubmit={submit} noValidate>
        <StarInput
          value={stars}
          onChange={(n) => {
            setStars(n)
            setError('')
          }}
        />
        <Field label="Your review (optional)" help={left <= 100 ? `${left} ${left === 1 ? 'character' : 'characters'} left.` : 'The rims, the surface, the lights, how busy it gets.'}>
          {(p) => <textarea {...p} rows={4} maxLength={MAX} value={comment} onChange={(e) => setComment(e.target.value)} />}
        </Field>
        <p className="muted" style={{ margin: 0, fontSize: 13 }}>
          Your rating is public and shows your username. Write about your own visit, and about the court, not about people.
        </p>
        <FormError>{error}</FormError>
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy ? 'Saving…' : mine ? 'Save changes' : 'Post rating'}
        </button>
      </form>
    </Sheet>
  )
}
