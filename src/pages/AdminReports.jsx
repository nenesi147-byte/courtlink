import { useCallback, useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { supabase } from '../lib/supabase.js'
import { useAuth } from '../lib/auth.jsx'
import { useData } from '../lib/data.jsx'
import { friendlyDbError } from '../lib/inbox.jsx'
import { photoUrl } from '../lib/photos.js'
import { TEEN_BUCKET, useAvatarUrl } from '../lib/avatars.js'
import { photoLinks } from '../lib/chatPhotos.js'
import { fromB64, openMessage } from '../lib/e2ee.js'
import { KIND_LABEL, REASON_LABEL } from '../lib/reports.js'
import { SlideChoice } from '../components/Controls.jsx'
import { HoldButton, HoldPanel, Veiled } from '../components/AuthorityHold.jsx'
import { Stars } from '../components/Stars.jsx'
import BackButton from '../components/BackButton.jsx'
import NotFound from './NotFound.jsx'
import { ClaimsTab, PioneersTab } from '../components/AdminPioneers.jsx'
import NumbersTab from '../components/AdminNumbers.jsx'
import ErrorsTab from '../components/AdminErrors.jsx'
import FeedbackTab from '../components/AdminFeedback.jsx'
import { useTitle } from '../lib/useTitle.js'

// A reported player's profile photo, hidden until the admin chooses to look.
function PlayerPhoto({ path, teen, label, alt }) {
  const url = useAvatarUrl({ given: path, teen })
  return (
    <Veiled label={label}>
      {url ? (
        <a href={url} target="_blank" rel="noreferrer">
          <img src={url} alt={alt} loading="lazy" />
        </a>
      ) : (
        <span className="muted">Loading the photo…</span>
      )}
    </Veiled>
  )
}

const ACTION_LABEL = {
  dismiss: 'Dismissed',
  resolve: 'Closed without action',
  suspend: 'Player suspended',
  cancel_game: 'Game cancelled',
  remove_photo: 'Photo removed',
  rename_court: 'Court renamed',
  remove_review: 'Review removed',
  referred: 'Reported to the authorities',
}

function when(at) {
  return new Date(at).toLocaleString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  })
}

// Where CourtLink's reviewers see reports and act on them. Only admins can open it.
// Photos in a reported chat, as small pictures that open full size in a new tab. Encrypted photos
// come with their keys from the report's evidence.
function ChatPhotoThumbs({ paths, label, keys = null }) {
  const [links, setLinks] = useState({})
  const key = (paths || []).join(',')
  const photoKeys = keys
  useEffect(() => {
    if (!key) return
    let stop = false
    photoLinks(key.split(','), photoKeys || {}).then((found) => !stop && setLinks(found))
    return () => {
      stop = true
    }
  }, [key])
  if (!paths?.length) return null
  return (
    <span className="admin-photos admin-chat-photos" aria-label={label}>
      {paths.map((path, i) =>
        links[path] ? (
          <Veiled key={path}>
            <a href={links[path]} target="_blank" rel="noreferrer">
              <img src={links[path]} alt={`${label}, photo ${i + 1}`} loading="lazy" />
            </a>
          </Veiled>
        ) : (
          <span key={path} className="chat-photo-wait" aria-hidden="true" />
        ),
      )}
    </span>
  )
}

// Chats are end to end encrypted. A chat report carries the keys of the messages the reporter
// shared, and this browser opens those messages with them. Nothing else in the chat can be read.
function useEvidence(t) {
  const [opened, setOpened] = useState(null)
  const evidence = t?.evidence
  useEffect(() => {
    if (!evidence?.length) {
      setOpened([])
      return
    }
    let stop = false
    Promise.all(
      evidence.map(async (e) => {
        try {
          const payload = await openMessage(fromB64(e.key), { userA: t.user_a, userB: t.user_b, sender: e.sender_id, body: e.body, iv: e.enc.iv })
          return {
            ...e,
            kind: 'text',
            shared: true,
            body: payload.t,
            game_id: payload.g,
            photo_keys: Object.fromEntries(payload.p.map((x) => [x.path, { k: x.k, iv: x.iv }])),
          }
        } catch {
          return { ...e, kind: 'text', shared: true, body: '', failed: true }
        }
      }),
    ).then((rows) => !stop && setOpened(rows))
    return () => {
      stop = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [evidence])
  return opened
}

const LATER = {
  deleted: 'The sender deleted it after the report.',
  removed: 'Removed by CourtLink.',
  edited: 'Edited after the report. This is how it read when reported.',
}

export default function AdminReports() {
  const auth = useAuth()
  const [params, setParams] = useSearchParams()
  const tab = ['claims', 'pioneers', 'feedback', 'numbers', 'errors'].includes(params.get('tab')) ? params.get('tab') : 'reports'
  const [status, setStatus] = useState('open')
  const [state, setState] = useState({ loading: true, reports: [], error: '' })
  useTitle(tab === 'claims' ? 'Pioneer claims' : tab === 'pioneers' ? 'Pioneers' : tab === 'feedback' ? 'Feedback' : tab === 'numbers' ? 'Numbers' : tab === 'errors' ? 'Errors' : 'Reports')

  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc('admin_reports', {
      p_status: status,
    })
    setState({
      loading: false,
      reports: Array.isArray(data) ? data : [],
      error: error ? "Reports didn't load. Try again." : '',
    })
  }, [status])

  useEffect(() => {
    if (auth.isAdmin && tab === 'reports') load()
  }, [auth.isAdmin, load, tab])

  if (!auth.ready || auth.profileLoading)
    return (
      <div className="page">
        <div className="skeleton" />
      </div>
    )
  if (!auth.isAdmin) return <NotFound what="page" />

  return (
    <div className="page">
      <BackButton />
      <h1 className="page-title">Review</h1>
      <nav className="admin-tabs" aria-label="What to review">
        {[
          ['reports', 'Reports'],
          ['claims', 'Pioneer claims'],
          ['pioneers', 'Pioneers'],
          ['feedback', 'Feedback'],
          ['numbers', 'Numbers'],
          ['errors', 'Errors'],
        ].map(([key, label]) => (
          <button
            key={key}
            type="button"
            className={tab === key ? 'btn btn-primary btn-small' : 'btn btn-secondary btn-small'}
            aria-current={tab === key ? 'page' : undefined}
            onClick={() =>
              setParams(key === 'reports' ? {} : { tab: key }, {
                replace: true,
              })
            }
          >
            {label}
          </button>
        ))}
      </nav>
      {tab === 'claims' && <ClaimsTab />}
      {tab === 'pioneers' && <PioneersTab />}
      {tab === 'feedback' && <FeedbackTab />}
      {tab === 'numbers' && <NumbersTab />}
      {tab === 'errors' && <ErrorsTab />}
      {tab === 'reports' && (
        <>
          <SlideChoice
            label="Which requests"
            options={[
              { value: 'open', label: 'Open' },
              { value: 'all', label: 'All' },
            ]}
            value={status}
            onPick={setStatus}
          />
          {state.error && <p className="form-error">{state.error}</p>}
          {state.loading ? (
            <div className="skeleton" />
          ) : state.reports.length === 0 ? (
            <p className="muted">{status === 'open' ? 'No open reports.' : 'No reports yet.'}</p>
          ) : (
            state.reports.map((r) => <ReportCard key={r.id} report={r} onChange={load} />)
          )}
        </>
      )}
    </div>
  )
}

function ReportCard({ report: r, onChange }) {
  const data = useData()
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState('')
  const [newName, setNewName] = useState('')
  const t = r.target
  const open = r.status === 'open'
  const shared = useEvidence(r.target_kind === 'chat' ? t : null)
  const chatLines =
    r.target_kind === 'chat' && t
      ? [...(t.messages || []), ...(shared || [])].sort((a, b) => new Date(a.created_at) - new Date(b.created_at) || a.id - b.id)
      : []

  async function act(action, value) {
    setBusy(action)
    setError('')
    try {
      const { error: err } = await supabase.rpc('admin_act', {
        p_report: r.id,
        p_action: action,
        p_value: value ?? null,
        p_note: note.trim() || null,
      })
      if (err) throw err
      setConfirm('')
      if (['cancel_game', 'remove_photo', 'rename_court', 'remove_review'].includes(action) || r.target_kind === 'review') data.reload()
      await onChange()
    } catch (e) {
      setError(friendlyDbError(e, "That didn't go through. Try again."))
    }
    setBusy('')
  }

  async function unsuspend(player) {
    setBusy('unsuspend')
    setError('')
    const { error: err } = await supabase.rpc('admin_unsuspend', {
      p_player: player,
    })
    if (err) setError(friendlyDbError(err, "That didn't go through. Try again."))
    else await onChange()
    setBusy('')
  }

  // A button that asks once more before doing something hard to undo.
  function Danger({ id, label, confirmLabel, value }) {
    if (confirm !== id) {
      return (
        <button type="button" className="btn btn-secondary btn-quiet-danger" disabled={Boolean(busy)} onClick={() => setConfirm(id)}>
          {label}
        </button>
      )
    }
    return (
      <span className="admin-actions">
        <button type="button" className="btn btn-danger" disabled={Boolean(busy)} onClick={() => act(id.split(':')[0], value)}>
          {busy ? 'Working…' : confirmLabel}
        </button>
        <button type="button" className="btn btn-secondary" onClick={() => setConfirm('')}>
          Cancel
        </button>
      </span>
    )
  }

  const people = t?.people || []
  const nameOf = (id) => people.find((x) => x.id === id)?.name || 'Former player'
  // Suspended people this report is about, so they can be unsuspended from here.
  const suspended = !t
    ? []
    : r.target_kind === 'player'
      ? t.account_status === 'suspended' ? [{ id: r.target_id, name: t.name }] : []
      : r.target_kind === 'game'
        ? t.organizer_status === 'suspended' && t.organizer_id ? [{ id: t.organizer_id, name: 'organizer' }] : []
        : r.target_kind === 'chat'
          ? people.filter((x) => x.id && x.status === 'suspended').map((x) => ({ id: x.id, name: x.name || 'Former player' }))
          : r.target_kind === 'review'
            ? t.author_status === 'suspended' ? [{ id: t.author_id, name: t.author || 'the author' }] : []
            : []

  return (
    <article className="card admin-report" aria-label={`${KIND_LABEL[r.target_kind]} report`}>
      <div className="admin-report-head">
        <strong>
          {KIND_LABEL[r.target_kind]}: {REASON_LABEL[r.reason]}
        </strong>
        <span className="muted">{when(r.created_at)}</span>
        <span className="muted">from {r.reporter || 'a former player'}</span>
        {!open && <span className="pill">{ACTION_LABEL[r.action] || r.status}</span>}
      </div>
      {r.details && <p style={{ margin: 0 }}>“{r.details}”</p>}
      {r.note && (
        <p className="muted" style={{ margin: 0 }}>
          Note: {r.note}
        </p>
      )}

      {!t && <p className="muted">What was reported no longer exists.</p>}

      {t && r.target_kind === 'player' && (
        <p style={{ margin: 0 }}>
          <Link to={`/players/${r.target_id}`}>{t.name}</Link> · {t.account_type === 'teen' ? 'Teen' : 'Adult'} ·{' '}
          {t.account_status === 'suspended' ? 'Suspended' : 'Active'}
          {t.bio && <span className="muted"> · Bio: {t.bio}</span>}
        </p>
      )}
      {/* The player's photo now, and the one they had when they were reported (or when the report was held) if it has changed since. */}
      {(() => {
        const now = t && r.target_kind === 'player' ? t.photo : null
        const kept = r.kept_photo && r.kept_photo.path !== now ? r.kept_photo : null
        if (!now && !kept) return null
        return (
          <div className="admin-photos">
            {now && (
              <figure className="admin-photo admin-photo-square">
                <PlayerPhoto path={now} teen={t.account_type === 'teen'} label="Show profile photo" alt={`${t.name}'s profile photo`} />
                <figcaption className="muted">Profile photo now</figcaption>
                {open && <Danger id="remove_profile_photo" label="Remove profile photo" confirmLabel="Yes, remove it" />}
              </figure>
            )}
            {kept && (
              <figure className="admin-photo admin-photo-square">
                <PlayerPhoto path={kept.path} teen={kept.bucket === TEEN_BUCKET} label="Show the photo kept with this report" alt="Profile photo kept with this report" />
                <figcaption className="muted">Profile photo kept with this report</figcaption>
              </figure>
            )}
          </div>
        )
      })()}
      {t && r.target_kind === 'game' && (
        <p style={{ margin: 0 }}>
          <Link to={`/games/${r.target_id}`}>
            {t.court || 'Unknown court'}, {when(t.starts_at)}
          </Link>{' '}
          · by {t.host_name || 'Former player'} · {t.status === 'cancelled' ? 'Cancelled' : 'Open'}
          {t.organizer_status === 'suspended' && ' · Organizer suspended'}
        </p>
      )}
      {t && r.target_kind === 'court' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <p style={{ margin: 0 }}>
            <Link to={`/courts/${r.target_id}`}>{t.name}</Link>
            {t.area && ` · ${t.area}`}
            {` · ${(t.photos || []).length === 1 ? '1 photo' : `${(t.photos || []).length} photos`}`}
          </p>
          {(t.photos || []).length > 0 && (
            <div className="admin-photos">
              {t.photos.map((p, i) => (
                <figure key={p.id} className="admin-photo">
                  <Veiled label={`Show photo ${i + 1}`}>
                    <a href={photoUrl(p.path)} target="_blank" rel="noreferrer">
                      <img src={photoUrl(p.path)} alt={`Photo ${i + 1} of the reported court`} loading="lazy" />
                    </a>
                  </Veiled>
                  {open && <Danger id={`remove_photo:${p.id}`} value={p.id} label={`Remove photo ${i + 1}`} confirmLabel="Yes, remove it" />}
                </figure>
              ))}
            </div>
          )}
        </div>
      )}
      {t && r.target_kind === 'review' && (
        <div className="admin-review">
          <p style={{ margin: 0 }}>
            Review of <Link to={`/courts/${t.court_id}`}>{t.court || 'a removed court'}</Link> by{' '}
            {t.author ? <Link to={`/players/${t.author_id}`}>{t.author}</Link> : 'a former player'}
            {t.author_status === 'suspended' && ' · Suspended'}
          </p>
          <blockquote className="admin-review-quote">
            <Stars value={t.stars} label={`${t.stars} out of 5 stars`} />
            {t.comment ? <span className="review-text">{t.comment}</span> : <em className="muted">Stars only, no words.</em>}
          </blockquote>
          {t.now === 'removed' && <span className="admin-history">This review is no longer on the court page.</span>}
          {t.now === 'edited' && (
            <span className="admin-history">
              Changed after the report. It now says: {t.now_stars} {t.now_stars === 1 ? 'star' : 'stars'}
              {t.now_comment ? `, “${t.now_comment}”` : ', no words'}.
            </span>
          )}
        </div>
      )}
      {t && r.target_kind === 'chat' && (
        <>
          <p style={{ margin: 0 }}>
            Between {people.map((x) => x.name || 'Former player').join(' and ')}
            {t.chat_status !== 'accepted' && ` · message request from ${nameOf(t.requested_by)}, not accepted`}
          </p>
          <p className="muted" style={{ margin: 0, fontSize: 14 }}>
            {t.teen
              ? "This is a teen chat. Teen chats aren't end to end encrypted, so its last 200 messages show here, with the words of any that were deleted in the last 30 days."
              : (t.evidence || []).length
              ? `The reporter shared ${t.evidence.length === 1 ? '1 message' : `${t.evidence.length} messages`}. The rest of the chat is end to end encrypted and can't be read.`
              : 'The reporter shared no encrypted messages. Only messages from before encryption and game updates show here.'}
          </p>
          {shared === null && <p className="muted">Opening the shared messages…</p>}
          <ol className="admin-messages" aria-label="Chat messages">
            {chatLines.map((m) => (
              <li key={`${m.shared ? 's' : 'm'}${m.id}`} className={m.shared ? 'admin-shared' : undefined}>
                <span>
                  <strong>{nameOf(m.sender_id)}:</strong>{' '}
                  {m.forwarded && <em>Forwarded: </em>}
                  {m.failed ? (
                    <em>Couldn't be opened. The key sent with the report doesn't fit this message.</em>
                  ) : m.kind === 'text' ? (
                    m.deleted_at ? <em>Deleted by the sender</em> : m.body
                  ) : m.kind === 'removed' ? (
                    <em>Removed by CourtLink</em>
                  ) : (
                    <em>{m.kind.replace('_', ' ')}</em>
                  )}
                  {m.kind !== 'text' && m.kind !== 'removed' && m.body ? `: ${m.body}` : ''}
                  {m.edited_at && !m.deleted_at && <em> (edited)</em>}
                  {m.game_id && m.shared && (
                    <>
                      {' '}
                      <Link to={`/games/${m.game_id}`}>Shared game</Link>
                    </>
                  )}
                  {m.photo_paths?.length > 0 && <ChatPhotoThumbs paths={m.photo_paths} keys={m.photo_keys} label="Photos in this message" />}
                  {m.now && <span className="admin-history">{LATER[m.now]}</span>}
                  {m.photos_expired_at && <em> (photos expired)</em>}
                  {(m.history || []).map((h, i) => (
                    <span key={i} className="admin-history">
                      {h.change === 'edited' ? 'Before an edit' : h.change === 'deleted' ? 'Before it was deleted' : 'Before CourtLink removed it'}
                      {h.body ? `: “${h.body}”` : ''}
                      {h.photo_paths?.length > 0 && <ChatPhotoThumbs paths={h.photo_paths} label="Photos kept for review" />}
                    </span>
                  ))}
                </span>
                {m.kind !== 'removed' && !['removed', 'deleted'].includes(m.now) && !m.deleted_at && (m.body || m.photo_paths?.length > 0) && (
                  <button
                    type="button"
                    className="btn-text"
                    style={{ padding: 0, whiteSpace: 'nowrap' }}
                    disabled={Boolean(busy)}
                    onClick={() => act('remove_message', String(m.id))}
                  >
                    Remove
                  </button>
                )}
              </li>
            ))}
          </ol>
        </>
      )}

      {r.referral && <HoldPanel report={r} onChange={onChange} />}

      {open && (
        <>
          <label className="visually-hidden" htmlFor={`note-${r.id}`}>
            Note for this report
          </label>
          <input
            id={`note-${r.id}`}
            className="admin-input"
            placeholder="Note (optional, only admins see it)"
            maxLength={500}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
          <div className="admin-actions">
            {t && r.target_kind === 'player' && t.account_status !== 'suspended' && (
              <Danger id="suspend" label={`Suspend ${t.name}`} confirmLabel={`Yes, suspend ${t.name}`} />
            )}
            {t && r.target_kind === 'game' && t.status === 'open' && <Danger id="cancel_game" label="Cancel game" confirmLabel="Yes, cancel it" />}
            {t && r.target_kind === 'game' && t.organizer_id && t.organizer_status !== 'suspended' && (
              <Danger id="suspend" label="Suspend organizer" confirmLabel="Yes, suspend organizer" />
            )}
            {t &&
              r.target_kind === 'chat' &&
              people
                .filter((x) => x.id && x.status !== 'suspended')
                .map((x) => (
                  <Danger key={x.id} id={`suspend:${x.id}`} value={x.id} label={`Suspend ${nameOf(x.id)}`} confirmLabel={`Yes, suspend ${nameOf(x.id)}`} />
                ))}
            {t && r.target_kind === 'review' && t.now !== 'removed' && <Danger id="remove_review" label="Remove review" confirmLabel="Yes, remove it" />}
            {t && r.target_kind === 'review' && t.author && t.author_status !== 'suspended' && (
              <Danger id="suspend" label={`Suspend ${t.author}`} confirmLabel={`Yes, suspend ${t.author}`} />
            )}
            {/* A review can't be held for the authorities from here: the database says how to do it instead. */}
            {t && !r.referral && r.target_kind !== 'review' && <HoldButton report={r} people={people} disabled={Boolean(busy)} onHeld={onChange} />}
            {/* A held report is closed by sending it, or by releasing the hold first. */}
            {!r.referral && (
              <>
                <button type="button" className="btn btn-secondary" disabled={Boolean(busy)} onClick={() => act('resolve')}>
                  Close, no action
                </button>
                <button type="button" className="btn btn-secondary" disabled={Boolean(busy)} onClick={() => act('dismiss')}>
                  Dismiss
                </button>
              </>
            )}
          </div>
          {t && r.target_kind === 'court' && (
            <form
              className="admin-actions"
              onSubmit={(e) => {
                e.preventDefault()
                act('rename_court', newName)
              }}
            >
              <label className="visually-hidden" htmlFor={`rename-${r.id}`}>
                New court name
              </label>
              <input
                id={`rename-${r.id}`}
                className="admin-input"
                placeholder="New court name"
                maxLength={80}
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
              />
              <button type="submit" className="btn btn-secondary" disabled={Boolean(busy) || newName.trim().length < 2}>
                Rename court
              </button>
            </form>
          )}
        </>
      )}
      {suspended.map((x) => (
        <button
          key={x.id}
          type="button"
          className="btn-text"
          style={{ alignSelf: 'flex-start', padding: 0 }}
          disabled={Boolean(busy)}
          onClick={() => unsuspend(x.id)}
        >
          Unsuspend {x.name}
        </button>
      ))}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
    </article>
  )
}
