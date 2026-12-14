import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useAuth } from '../lib/auth.jsx'
import { useData } from '../lib/data.jsx'
import { useSearch } from '../lib/search.jsx'
import { supabase } from '../lib/supabase.js'
import { SlideChoice } from '../components/Controls.jsx'
import PlacePicker from '../components/PlacePicker.jsx'
import { inPlace } from '../lib/filters.js'
import { addCourtLink } from '../lib/placeView.js'
import { Field, FormError } from '../components/Form.jsx'
import DataGate from '../components/DataGate.jsx'
import { useTitle } from '../lib/useTitle.js'
import { GameCard } from '../components/Cards.jsx'
import BackButton from '../components/BackButton.jsx'
import NotFound from './NotFound.jsx'

const FORMATS = { '1v1': 2, '3v3': 6, '4v4': 8, '5v5': 10 }
const SKILLS = ['Beginner', 'Intermediate', 'Advanced', 'All levels']

// Today's date in a city's own time zone, as YYYY-MM-DD.
function localDate(timeZone, addDays = 0) {
  const d = new Date(Date.now() + addDays * 86400000)
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d)
}

// Database messages are already written for people; show them as they are.
function friendlyGameError(error) {
  const text = String(error?.message || '')
  if (/failed to fetch|network/i.test(text)) return "We couldn't reach CourtLink. Check your connection and try again."
  return text.replace(/^.*?ERROR:\s*/, '') || 'Something went wrong. Try again.'
}

export default function CreateGame() {
  useTitle('Create a game')
  const auth = useAuth()

  if (!auth.ready) return null
  if (!auth.user) {
    return (
      <div className="page page-narrow">
        <h1 className="page-title">Create a game</h1>
        <div className="card" style={{ gap: 10 }}>
          <p className="muted">Log in to organize a game. Any adult player can post one.</p>
          <Link className="btn btn-primary" to="/login?next=%2Fcreate">
            Log in
          </Link>
          <Link className="btn btn-secondary" to="/signup?next=%2Fcreate">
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
        <h1 className="page-title">Create a game</h1>
        <p className="note-warm">
          {auth.isTeen
            ? 'Organizing games is for players aged 18 and over. You can still join games marked Open to 13 and over once a parent approves your account.'
            : "Your account can't organize games right now."}
        </p>
      </div>
    )
  }
  return (
    <DataGate>
      <CreateForm />
    </DataGate>
  )
}

// Changing a game you posted: its court, time, format, skill level, cost and size. Who can join stays as
// it was, because players already asked to join on that basis. Players who joined or asked to join are
// told what changed (`edit_game` does that), so they never turn up at the old time or place.
export function EditGame() {
  useTitle('Edit game')
  const auth = useAuth()
  if (!auth.ready || auth.profileLoading) return null
  return (
    <DataGate>
      <EditGate />
    </DataGate>
  )
}

function EditGate() {
  const { id } = useParams()
  const auth = useAuth()
  const data = useData()
  const game = data.gameById(id)
  if (!game || !auth.user || game.organizer?.id !== auth.user.id) return <NotFound what="game" />
  if (game.cancelledBy || game.status === 'cancelled' || game.startsAt <= new Date()) {
    return (
      <div className="page page-narrow">
        <BackButton esc={false} />
        <h1 className="page-title">Edit game</h1>
        <p className="note-warm">This game has already started or was cancelled, so it can't be changed.</p>
        <Link className="btn btn-secondary" to={`/games/${game.id}`}>
          Back to the game
        </Link>
      </div>
    )
  }
  return <CreateForm game={game} />
}

// A game's start as the date and time fields want them, in the court's own time zone.
function localParts(when, timeZone) {
  const date = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(when)
  const time = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(when)
  return { date, time }
}

function CreateForm({ game = null }) {
  const navigate = useNavigate()
  const data = useData()
  const search = useSearch()
  const [params] = useSearchParams()
  const editing = Boolean(game)
  const pickedCourt = data.courtById(game ? game.court : params.get('court') || '')
  const [place, setPlace] = useState(() =>
    pickedCourt
      ? { country: pickedCourt.country, region: pickedCourt.region, city: pickedCourt.city || '' }
      : { country: search.country, region: search.region, city: search.city }
  )
  // The search place may still be settling when this page opens; follow it until a place is set.
  useEffect(() => {
    if (!place.country && search.country) setPlace({ country: search.country, region: search.region, city: search.city })
  }, [place.country, search.country, search.region, search.city])
  const courts = useMemo(
    () => data.courts.filter((c) => inPlace(c, place)).sort((a, b) => a.name.localeCompare(b.name)),
    [data.courts, place]
  )

  const [form, setForm] = useState(() =>
    game
      ? {
          courtId: game.court,
          ...localParts(game.startsAt, game.timezone || 'UTC'),
          format: game.format,
          skill: game.skill,
          total: game.total,
          filled: game.total - game.open,
          paid: !game.isFree,
          amount: game.isFree ? '' : String(game.cost || '').replace(/[^0-9]/g, ''),
          age: game.ageRule,
          private: game.private,
        }
      : {
          courtId: pickedCourt ? pickedCourt.id : '',
          date: '',
          time: '18:00',
          format: '5v5',
          skill: 'All levels',
          total: 10,
          filled: 1,
          paid: false,
          amount: '',
          age: 'adults',
          private: false,
        }
  )
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [busy, setBusy] = useState(false)
  const ERROR_KEYS = { courtId: 'court', date: 'date', time: 'time', total: 'total', filled: 'filled', amount: 'amount', format: 'total' }
  // Changing a field clears its old error message.
  const set = (key, value) => {
    setForm((f) => ({ ...f, [key]: value }))
    if (ERROR_KEYS[key]) setErrors((e) => ({ ...e, [ERROR_KEYS[key]]: undefined }))
  }

  // Dates and prices follow the chosen court's place, or the place being searched.
  const chosen = data.courtById(form.courtId)
  const where = chosen ? data.placeOf(chosen) : null
  const timeZone = where?.timezone || data.cityById(place.city)?.timezone || data.regionById(place.region)?.timezone || 'UTC'
  const currency = where?.currency || data.countryByCode(place.country)?.currency || ''
  const minDate = localDate(timeZone)
  const maxDate = localDate(timeZone, 60)
  const date = form.date || localDate(timeZone, 1)
  const open = Number(form.total) - Number(form.filled)

  // The card players will see, built from the form as it's filled in. Words match the real card.
  const dayText =
    date === localDate(timeZone)
      ? 'Today'
      : date === localDate(timeZone, 1)
        ? 'Tomorrow'
        : new Date(`${date}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })
  const timeText = /^\d{2}:\d{2}$/.test(form.time)
    ? new Date(`1970-01-01T${form.time}:00Z`).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' })
    : 'time to pick'
  const amount = Math.round(Number(form.amount))
  const preview = {
    id: 'preview',
    court: form.courtId,
    day: dayText,
    time: timeText,
    format: form.format,
    skill: form.skill,
    cost: !form.paid ? 'Free' : amount >= 1 ? `${currency}${amount.toLocaleString('en-US')}` : 'Paid',
    open: Math.max(open || 0, 0),
    total: Number(form.total) || 0,
    age: form.age === '13plus' ? 'Open to 13 and over' : 'Adults only',
    private: form.private,
  }

  // A new format resets the player count to that format's usual size. When editing, players who are
  // already in keep their spots, so the size never drops below them.
  function pickFormat(format) {
    if (editing) return setForm((f) => ({ ...f, format, total: Math.max(FORMATS[format], Number(f.filled) || 0) }))
    setForm((f) => ({ ...f, format, total: FORMATS[format], filled: Math.min(Number(f.filled) || 1, FORMATS[format] - 1) }))
  }

  function validate() {
    const e = {}
    const total = Number(form.total)
    const filled = Number(form.filled)
    if (!form.courtId) e.court = 'Pick a court.'
    if (!date || date < minDate || date > maxDate) e.date = 'Pick a date from today up to 60 days ahead.'
    if (!form.time) e.time = 'Pick a start time.'
    if (!Number.isInteger(total) || total < FORMATS[form.format] || total > 30) e.total = `A ${form.format} game needs ${FORMATS[form.format]} to 30 players.`
    if (editing) {
      if (!e.total && total < filled) e.total = `${filled} players are already in, so keep at least ${filled} spots.`
    } else if (!Number.isInteger(filled) || filled < 1 || filled >= total) e.filled = 'Count yourself, and leave at least one open spot.'
    if (form.paid && !(Number(form.amount) >= 1)) e.amount = 'Enter the cost per player.'
    return e
  }

  async function submit(ev) {
    ev.preventDefault()
    setFormError('')
    const e = validate()
    setErrors(e)
    if (Object.keys(e).length) return
    setBusy(true)
    if (editing) {
      const { error } = await supabase.rpc('edit_game', {
        p_game: game.id,
        p_court_id: form.courtId,
        p_local_date: date,
        p_local_time: form.time,
        p_format: form.format,
        p_skill: form.skill,
        p_spots_total: Number(form.total),
        p_is_free: !form.paid,
        p_cost_amount: form.paid ? Math.round(Number(form.amount)) : null,
      })
      if (error) {
        setFormError(friendlyGameError(error))
        setBusy(false)
        return
      }
      // Public or private is saved on its own. Players aren't told about it: nothing changes for them.
      if (form.private !== game.private) {
        const { error: seenError } = await supabase.rpc('set_game_visibility', { p_game: game.id, p_visibility: form.private ? 'private' : 'public' })
        if (seenError) {
          setFormError(friendlyGameError(seenError))
          setBusy(false)
          return
        }
      }
      await data.reload()
      navigate(`/games/${game.id}?saved=1`, { replace: true })
      return
    }
    const { data: id, error } = await supabase.rpc('create_game', {
      p_court_id: form.courtId,
      p_local_date: date,
      p_local_time: form.time,
      p_format: form.format,
      p_skill: form.skill,
      p_spots_total: Number(form.total),
      p_spots_filled: Number(form.filled),
      p_is_free: !form.paid,
      p_cost_amount: form.paid ? Math.round(Number(form.amount)) : null,
      p_age_rule: form.age,
      p_visibility: form.private ? 'private' : 'public',
    })
    if (error) {
      setFormError(friendlyGameError(error))
      setBusy(false)
      return
    }
    await data.reload()
    navigate(`/games/${id}?posted=1`, { replace: true })
  }

  return (
    <div className="page page-narrow create-page">
      {editing && <BackButton esc={false} />}
      <h1 className="page-title">{editing ? 'Edit game' : 'Create a game'}</h1>
      <div className="create-layout">
        <form id="create-game" className="card form" onSubmit={submit} noValidate>
          <h2 className="form-section">Where and when</h2>
          <div className="field">
            <span className="label">Where</span>
            <PlacePicker
              label="Where"
              value={place}
              onChange={(next) => {
                setPlace(next)
                set('courtId', '')
              }}
            />
          </div>
          <Field label="Court" error={errors.court}>
            {(p) => (
              <select {...p} value={form.courtId} onChange={(e) => set('courtId', e.target.value)}>
                <option value="">{courts.length ? 'Choose a court' : 'No courts listed here yet'}</option>
                {courts.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}, {c.area}
                    {place.city ? '' : `, ${data.placeOf(c).name}`}
                  </option>
                ))}
              </select>
            )}
          </Field>
          {!editing && courts.find((c) => c.id === form.courtId)?.needsApproval && (
            <p className="note-dashed" style={{ margin: 0 }}>
              This court's pioneers approve games first. Yours stays hidden until one of them says yes, and you'll be told either way.
            </p>
          )}
          <p className="field-help" style={{ marginTop: -6 }}>
            Court not listed? <Link to={`${addCourtLink(place)}&next=create`}>Add it</Link>
          </p>

          <div className="field-row">
            <Field label="Date" error={errors.date}>
              {(p) => <input {...p} type="date" min={minDate} max={maxDate} value={date} onChange={(e) => set('date', e.target.value)} />}
            </Field>
            <Field label="Start time" error={errors.time}>
              {(p) => <input {...p} type="time" step={900} value={form.time} onChange={(e) => set('time', e.target.value)} />}
            </Field>
          </div>
          <p className="field-help" style={{ marginTop: -6 }}>
            Local time {where ? `in ${where.name}` : "at the court"}.
          </p>

          <h2 className="form-section">The game</h2>
          <div className="filter-group" role="group" aria-label="Format">
            <span className="label">Format</span>
            <SlideChoice options={Object.keys(FORMATS).map((f) => ({ value: f, label: f }))} value={form.format} onPick={pickFormat} />
          </div>

          <div className="filter-group" role="group" aria-label="Skill level">
            <span className="label">Skill level</span>
            <SlideChoice options={SKILLS.map((s) => ({ value: s, label: s }))} value={form.skill} onPick={(s) => set('skill', s)} />
          </div>

          <div className="field-row stack-phone">
            <Field label="Total players" help="Include subs if you want them." error={errors.total}>
              {(p) => <input {...p} type="number" inputMode="numeric" min={FORMATS[form.format]} max={30} value={form.total} onChange={(e) => set('total', e.target.value)} />}
            </Field>
            {!editing && (
              <Field label="Players you already have" help="Including you." error={errors.filled}>
                {(p) => <input {...p} type="number" inputMode="numeric" min={1} max={29} value={form.filled} onChange={(e) => set('filled', e.target.value)} />}
              </Field>
            )}
          </div>
          {editing && (
            <p className="muted" style={{ marginTop: -6 }}>
              {form.filled} {Number(form.filled) === 1 ? 'player is' : 'players are'} already in.
            </p>
          )}
          {open > 0 && (
            <p className="muted" style={{ marginTop: -6 }}>
              {open} open {open === 1 ? 'spot' : 'spots'} will show on CourtLink.
            </p>
          )}

          <h2 className="form-section">{editing ? 'Cost and who can find it' : 'Cost and who can join'}</h2>
          <div className="filter-group" role="group" aria-label="Cost">
            <span className="label">Cost</span>
            <SlideChoice
              options={[
                { value: false, label: 'Free' },
                { value: true, label: 'Paid' },
              ]}
              value={Boolean(form.paid)}
              onPick={(paid) => set('paid', paid)}
            />
          </div>
          {form.paid && (
            <>
              <Field label={`Cost per player (${currency})`} error={errors.amount}>
                {(p) => <input {...p} type="number" inputMode="numeric" min={1} value={form.amount} onChange={(e) => set('amount', e.target.value)} />}
              </Field>
              <p className="note-dashed">CourtLink doesn't handle payments. Collect money at the court, and never ask players to pay a stranger in advance.</p>
            </>
          )}

          {editing && (
            <p className="field-help">
              Who can join stays as it is: {form.age === '13plus' ? 'open to 13 and over' : 'adults only'}. To change that, cancel this game and post a new one.
            </p>
          )}
          {!editing && <div className="filter-group" role="group" aria-label="Who can join">
            <span className="label">Who can join</span>
            <SlideChoice
              options={[
                { value: 'adults', label: 'Adults only' },
                { value: '13plus', label: 'Open to 13 and over' },
              ]}
              value={form.age}
              onPick={(age) => set('age', age)}
            />
            {form.age === '13plus' && (
              <p className="field-help">Players aged 13 to 17 can see this game and ask to join. Private chats with teen players are turned off, so you only see their name and note.</p>
            )}
          </div>}

          <div className="filter-group" role="group" aria-label="Who can find it">
            <span className="label">Who can find it</span>
            <SlideChoice
              options={[
                { value: false, label: 'Public' },
                { value: true, label: 'Private' },
              ]}
              value={Boolean(form.private)}
              onPick={(choice) => set('private', choice)}
            />
            <p className="field-help">
              {form.private
                ? "Only people you send the link to can open it and ask to join. It won't show on Explore, the map or the court's page."
                : "Anyone on CourtLink can find it on Explore, the map and the court's page."}
              {form.private && editing && !game.private && ' People who already have the link can still open it.'}
            </p>
          </div>

        </form>

        <aside className="create-aside" aria-label="Preview and publish">
          <span className="label">Preview</span>
          <GameCard game={preview} preview />
          <p className="field-help" style={{ margin: 0 }}>
            {editing
              ? 'Players who joined or asked to join will be told what changed.'
              : form.private
                ? 'This is how your game will look to the people you send the link to.'
                : "This is how your game will show on Explore and on the court's page."}
          </p>
          <FormError>{formError}</FormError>
          <button type="submit" form="create-game" className="btn btn-primary" disabled={busy}>
            {editing ? (busy ? 'Saving…' : 'Save changes') : busy ? 'Publishing…' : 'Publish game'}
          </button>
          {editing && (
            <Link className="btn btn-secondary" to={`/games/${game.id}`}>
              Don't change anything
            </Link>
          )}
        </aside>
      </div>
    </div>
  )
}
