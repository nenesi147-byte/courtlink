import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase.js'
import { useAuth } from '../lib/auth.jsx'
import { useData } from '../lib/data.jsx'
import { CHAT_FIELDS, friendlyDbError, toChat, useInbox } from '../lib/inbox.jsx'
import { useKeys } from '../lib/keys.jsx'
import { useCleanText } from '../lib/useCleanText.js'
import { useGameLine } from './Inbox.jsx'
import { dayKey, dividerLabel, fullStamp, shortTime } from '../lib/chatTime.js'
import { useLongPress } from '../lib/useLongPress.js'
import BlockButton from '../components/BlockButton.jsx'
import { useBlocks } from '../lib/blocks.jsx'
import { useTitle } from '../lib/useTitle.js'
import ReportButton from '../components/ReportButton.jsx'
import PlayerName from '../components/PlayerName.jsx'
import MessageMenu from '../components/MessageMenu.jsx'
import { DeleteSheet, ForwardSheet, PickGameSheet } from '../components/MessageSheets.jsx'
import GameShareCard from '../components/GameShareCard.jsx'
import { gameLink, linkedGameId } from '../lib/share.js'
import { MAX_CHAT_PHOTOS, cachedPhotoLink, forgetPhotoLink, photoLinks, photosLeftToday, rememberOpenedPhoto, removeUnsentPhotos, uploadChatPhotos } from '../lib/chatPhotos.js'
import { PHOTO_ERRORS, shrinkPhoto } from '../lib/photos.js'
import PhotoViewer from '../components/PhotoViewer.jsx'
import ChatVideo, { clock } from '../components/ChatVideo.jsx'
import { MediaProblem, mediaStatus, rememberOpenedVideo, uploadMedia } from '../lib/chatMedia.js'
import { BackIcon, BallIcon, PhotoIcon, CloseIcon, CopyIcon, EditIcon, ForwardIcon, MoreIcon, ReplyIcon, SelectIcon, TrashIcon } from '../components/Icons.jsx'
import { initialsOf } from '../components/ProfileCard.jsx'

const MAX_LENGTH = 1000
const EDIT_MS = 15 * 60 * 1000
const MAX_FORWARD = 10
// New messages arrive live. This check is only a backup: often while the live connection is
// down, rarely while it's up.
const CHECK_MS = 4000
const CHECK_WHILE_LIVE_MS = 30000
const GAME_FIELDS = 'id, starts_at, format, skill, status, court_id, organizer_id, spots_total, spots_filled, cost_label, age_rule'
// Live updates for shared games cover up to this many games per chat.
const LIVE_GAMES = 100
const MESSAGE_FIELDS =
  'id, sender_id, kind, body, enc, created_at, game_id, conversation_id, reply_to, edited_at, deleted_at, forwarded, photo_paths, photos_expired_at'
// A report shares the last 5 messages the other person sent, and your replies between them.
const REPORT_THEIRS = 5
const REPORT_MAX = 10

// What the little grey lines in a chat say, from your point of view.
function eventText(kind, mine, name, game) {
  const it = game ? 'this game' : 'a game'
  switch (kind) {
    case 'game':
      return mine ? `You asked about ${it}` : `${name} asked about ${it}`
    case 'request':
      return mine ? `You asked to join ${it}` : `${name} asked to join ${it}`
    case 'accepted':
      return mine ? `You accepted ${name}'s request` : `${name} accepted your request. You're in.`
    case 'declined':
      return mine ? `You declined ${name}'s request` : `${name} declined your request`
    case 'withdrawn':
      return mine ? `You withdrew from ${it}` : `${name} withdrew from ${it}`
    case 'game_cancelled':
      return mine ? `You cancelled ${it}` : `${name} cancelled ${it}`
    case 'removed':
      return 'A message was removed by CourtLink'
    default:
      return ''
  }
}

// A short line about a message, for replies and screen reader labels.
function snippet(m, clean = (t) => t) {
  if (!m) return 'Earlier message'
  if (m.kind === 'removed') return 'Removed by CourtLink'
  if (m.deleted_at) return 'Deleted message'
  if (m.sealed) return "Message that can't be opened here"
  if (!m.body && m.video) return 'Video'
  const photos = m.photo_paths?.length || 0
  if (!m.body && photos) return photos > 1 ? `${photos} photos` : 'Photo'
  if (!m.body && m.game_id) return 'Shared a game'
  const text = clean(m.body)
  return text.length > 100 ? `${text.slice(0, 100)}…` : text
}

// What Copy puts on the clipboard: the words, plus the game's link for a shared game.
function copyable(m) {
  if (!m.game_id || (m.body || '').includes(`/games/${m.game_id}`)) return m.body
  return [m.body, gameLink(m.game_id)].filter(Boolean).join('\n')
}

// Web addresses in a message become links. CourtLink links open inside CourtLink; others open
// in a new tab and aren't vouched for.
const URL_RE = /(https?:\/\/[^\s<]+[^\s<.,;:!?)\]'"])/g
function Linkified({ text, clean = (t) => t }) {
  const stop = (e) => e.stopPropagation()
  return text.split(URL_RE).map((part, i) => {
    if (i % 2 === 0) return clean(part)
    let own = null
    try {
      const u = new URL(part)
      if (u.origin === window.location.origin || u.hostname === 'courtlink-e49.pages.dev') own = u.pathname + u.search
    } catch {
      return part
    }
    return own ? (
      <Link key={i} to={own} onClick={stop}>
        {clean(part)}
      </Link>
    ) : (
      <a key={i} href={part} target="_blank" rel="noopener noreferrer nofollow ugc" onClick={stop}>
        {clean(part)}
      </a>
    )
  })
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    // Older browsers: copy through a hidden text box.
    const box = document.createElement('textarea')
    box.value = text
    box.setAttribute('readonly', '')
    box.style.position = 'fixed'
    box.style.opacity = '0'
    document.body.appendChild(box)
    box.select()
    const ok = document.execCommand('copy')
    box.remove()
    return ok
  }
}

// One text message. Tap shows the full date (or selects it while selecting). Press and hold,
// right click, or the ⋯ button opens its actions.
function Message({ m, mine, name, replied, repliedName, selecting, selected, expanded, flash, menuOpen, game, you, now, links, clean, onPhoto, onBrokenPhoto, onTap, onMenu, onJump }) {
  const more = useRef(null)
  const press = useLongPress((target) => onMenu(m, target))
  const deleted = Boolean(m.deleted_at)
  const at = new Date(m.created_at)
  const who = mine ? 'You' : name
  const { wasLongPress, ...handlers } = press
  // A video message carries two files: the video and its still picture. Neither shows as a photo.
  const hasVideo = Boolean(m.video && m.photo_paths?.includes(m.video.path))
  const photoPaths = (m.photo_paths || []).filter((path) => !path.endsWith('.vbin') && path !== m.video?.poster)

  return (
    <li id={`msg-${m.id}`} className={`msg-row${mine ? ' mine' : ''}${selected ? ' selected' : ''}${flash ? ' flash' : ''}`}>
      {selecting && (
        <input type="checkbox" className="msg-check" checked={selected} onChange={() => onTap(m)} aria-label={`Select message from ${who}: ${snippet(m, clean)}`} />
      )}
      <div
        className={`bubble${mine ? ' mine' : ''}${deleted ? ' deleted' : ''}`}
        {...handlers}
        // Runs before links and cards inside the message: the click that ends a long press is
        // ignored, and while selecting, a tap anywhere on the message selects it.
        onClickCapture={(e) => {
          if (wasLongPress() || selecting) {
            e.preventDefault()
            e.stopPropagation()
            if (selecting) onTap(m)
          }
        }}
        onClick={() => onTap(m)}
      >
        <span className="visually-hidden">{who}: </span>
        {m.forwarded && !deleted && <span className="bubble-forwarded">Forwarded</span>}
        {m.reply_to && !deleted && (
          <button
            type="button"
            className="bubble-quote"
            onClick={(e) => {
              e.stopPropagation()
              onJump(m.reply_to)
            }}
          >
            <span className="visually-hidden">Reply to </span>
            <strong>{repliedName}</strong>
            <span>{snippet(replied, clean)}</span>
          </button>
        )}
        {!deleted && hasVideo && <ChatVideo video={m.video} poster={links[m.video.poster]} who={who} />}
        {!deleted && photoPaths.length > 0 && (
          <span className={`bubble-photos count-${photoPaths.length}`}>
            {photoPaths.map((path, i) => (
              <button
                key={path}
                type="button"
                className="chat-photo"
                aria-label={`Open photo ${i + 1} of ${photoPaths.length} from ${who}`}
                onClick={(e) => {
                  e.stopPropagation()
                  onPhoto(m, i)
                }}
              >
                {links[path] ? <img src={links[path]} alt="" loading="lazy" onError={() => onBrokenPhoto(path)} /> : <span className="chat-photo-wait" aria-hidden="true" />}
              </button>
            ))}
          </span>
        )}
        {!deleted && m.photos_expired_at && (
          <span className="bubble-expired">
            {m.video ? 'Video no longer available. Chat videos are kept for 30 days.' : 'Photo no longer available. Chat photos are kept for 90 days.'}
          </span>
        )}
        {deleted ? (
          <span className="bubble-body">{mine ? 'You deleted this message' : 'This message was deleted'}</span>
        ) : m.sealed ? (
          <span className="bubble-body sealed">This message was sent to an older chat key, so it can't be opened on this device.</span>
        ) : (
          m.body && (
            <span className="bubble-body">
              <Linkified text={m.body} clean={clean} />
            </span>
          )
        )}
        {m.game_id && !deleted && (game === undefined ? <span className="game-share loading">Loading the game…</span> : <GameShareCard game={game} you={you} now={now} />)}
        <span className="bubble-time">
          {expanded ? fullStamp(at) : shortTime(at)}
          {m.edited_at && !deleted && (expanded ? ` · Edited at ${shortTime(new Date(m.edited_at))}` : ' · Edited')}
        </span>
      </div>
      {!selecting && (
        <button
          ref={more}
          type="button"
          className="msg-more"
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          aria-label={`Options for ${mine ? 'your message' : `${name}'s message`} at ${shortTime(at)}`}
          onClick={() => onMenu(m, more.current)}
        >
          <MoreIcon />
        </button>
      )}
    </li>
  )
}

// A fresh chat screen for each chat, so nothing carries over when you switch.
export default function ChatRoute() {
  const { id } = useParams()
  return <Chat key={id} id={id} />
}

function Chat({ id }) {
  const navigate = useNavigate()
  const auth = useAuth()
  const inbox = useInbox()
  const data = useData()
  const gameLine = useGameLine()
  const blocks = useBlocks()
  const keys = useKeys()
  const clean = useCleanText()
  const me = auth.user?.id
  const markRead = inbox?.markRead

  // The chat comes from the Inbox list when it's there, so changes (like an accepted request)
  // show up straight away. Older chats outside the list are loaded on their own.
  const listed = inbox?.chatById(id)
  const [fetched, setFetched] = useState({ status: 'loading', chat: null })
  const [accepted, setAccepted] = useState(false)
  const base = listed || fetched.chat
  const chat = base && accepted ? { ...base, isRequest: false, waiting: false } : base
  const chatStatus = listed ? 'ready' : fetched.status

  const [messages, setMessages] = useState([])
  const [messagesStatus, setMessagesStatus] = useState('loading')
  const [games, setGames] = useState({})
  const [joinRequests, setJoinRequests] = useState([])
  const [draft, setDraft] = useState('')
  const [sendError, setSendError] = useState('')
  const [sending, setSending] = useState(false)
  const [busy, setBusy] = useState(false)
  const [actionError, setActionError] = useState('')
  // Message actions.
  const [replyTo, setReplyTo] = useState(null)
  const [editing, setEditing] = useState(null)
  const [menu, setMenu] = useState(null)
  const [selecting, setSelecting] = useState(false)
  const [selected, setSelected] = useState([])
  const [expanded, setExpanded] = useState(null)
  const [flash, setFlash] = useState(null)
  const [toDelete, setToDelete] = useState(null)
  const [toForward, setToForward] = useState(null)
  const [toast, setToast] = useState('')
  // Sharing a game: the picker, the game waiting to be sent, and where you stand in each game shown.
  const [picking, setPicking] = useState(false)
  const [attach, setAttach] = useState(null)
  const [you, setYou] = useState({})
  const [now, setNow] = useState(() => Date.now())
  // Photos: the ones picked to send, links to show the ones in the chat, and the full screen viewer.
  const [picked, setPicked] = useState([])
  // A video picked to send: { id, state: 'shrinking' | 'ready', progress, out, preview }.
  const [clip, setClip] = useState(null)
  const [store, setStore] = useState({ ready: false, videos: false })
  const [uploading, setUploading] = useState(null)
  const [preparing, setPreparing] = useState(false)
  const [links, setLinks] = useState({})
  const [viewer, setViewer] = useState(null)
  const fileInput = useRef(null)
  const previews = useRef([])
  const broken = useRef(new Set())
  const savedDraft = useRef('')
  const box = useRef(null)
  const toastTimer = useRef(null)

  const lastId = useRef(0)
  // Messages you deleted just for yourself. A check that was already on its way can't bring them back.
  const hiddenIds = useRef(new Set())
  const asked = useRef(new Set())
  const lastCheck = useRef(Date.now())
  const listRef = useRef(null)
  // True while you're at the bottom of the chat, so new messages keep it there.
  const atBottom = useRef(true)
  const otherId = chat?.otherId
  // The two people in the chat, in the order the database keeps them. Encryption is tied to it.
  const pairKey = chat ? `${chat.userA}:${chat.userB}` : ''
  const pair = useRef(null)
  pair.current = chat ? { userA: chat.userA, userB: chat.userB } : null
  const openRows = keys.openRows
  useTitle(chat ? `Chat with ${chat.otherName}` : 'Chat')

  useEffect(() => {
    if (!me || listed) return
    let stop = false
    supabase
      .from('conversations')
      .select(CHAT_FIELDS)
      .eq('id', id)
      .maybeSingle()
      .then(({ data: row, error }) => {
        if (stop) return
        setFetched(error ? { status: 'error', chat: null } : row ? { status: 'ready', chat: toChat(row, me) } : { status: 'missing', chat: null })
      })
    return () => {
      stop = true
    }
  }, [id, me, listed])

  // Whether you organize, are in, or asked to join each game.
  const loadYou = useCallback(
    async (ids) => {
      if (!me || !ids.length) return
      const { data: rows } = await supabase.from('join_requests').select('game_id, status').eq('player_id', me).in('game_id', ids)
      setYou((prev) => {
        const next = { ...prev }
        ids.forEach((g) => delete next[g])
        ;(rows || []).forEach((r) => {
          if (r.status === 'accepted' || r.status === 'pending') next[r.game_id] = r.status
        })
        return next
      })
    },
    [me],
  )

  // Games mentioned in the chat, looked up once each. A game that can't be found is stored as
  // null, so its card can say so instead of waiting forever.
  const needGames = useCallback(
    async (ids) => {
      const missing = [...new Set(ids.filter((g) => g && !asked.current.has(g)))]
      if (!missing.length) return
      missing.forEach((g) => asked.current.add(g))
      const { data: rows, error } = await supabase.from('games').select(GAME_FIELDS).in('id', missing)
      if (error) {
        missing.forEach((g) => asked.current.delete(g))
        return
      }
      const found = Object.fromEntries((rows || []).map((g) => [g.id, g]))
      setGames((prev) => ({ ...prev, ...Object.fromEntries(missing.map((g) => [g, found[g] || null])) }))
      loadYou(missing)
    },
    [loadYou],
  )

  // Join requests waiting between the two of you, on either person's games.
  const loadJoinRequests = useCallback(async () => {
    if (!me || !otherId) return
    const { data: rows } = await supabase.from('join_requests').select('id, status, game_id, player_id').in('player_id', [me, otherId]).eq('status', 'pending')
    setJoinRequests(rows || [])
    needGames((rows || []).map((r) => r.game_id))
  }, [me, otherId, needGames])

  useEffect(() => {
    loadJoinRequests()
  }, [loadJoinRequests])

  // Adds messages to the screen, skipping any already there.
  const addMessages = useCallback(
    (found, { first = false } = {}) => {
      const rows = found.filter((r) => !hiddenIds.current.has(r.id))
      if (!rows.length) return
      lastId.current = Math.max(lastId.current, ...rows.map((r) => r.id))
      // Rows already on screen are updated: the database's copy wins over the one shown while sending.
      setMessages((prev) => {
        const byId = new Map(rows.map((r) => [r.id, r]))
        const seen = new Set(prev.map((m) => m.id))
        const fresh = rows.filter((r) => !seen.has(r.id))
        const merged = prev.map((m) => (byId.has(m.id) ? { ...m, ...byId.get(m.id) } : m))
        return fresh.length ? merged.concat(fresh).sort((a, b) => a.id - b.id) : merged
      })
      needGames(rows.map((r) => r.game_id))
      if (first) return
      if (rows.some((r) => r.sender_id !== me)) markRead?.(id)
      // Someone asked to join, answered or cancelled: refresh the requests and the games.
      if (rows.some((r) => r.kind !== 'text')) {
        loadJoinRequests()
        data.reload()
      }
    },
    [id, me, markRead, needGames, loadJoinRequests, data],
  )

  // Edits and deletions replace what's on screen.
  const changeMessages = useCallback((rows) => {
    const byId = new Map(rows.map((r) => [r.id, r]))
    setMessages((prev) => prev.map((m) => (byId.has(m.id) ? { ...m, ...byId.get(m.id) } : m)))
  }, [])

  const loadMessages = useCallback(
    async ({ all = false } = {}) => {
      lastCheck.current = Date.now()
      const query = supabase.from('messages').select(MESSAGE_FIELDS).eq('conversation_id', id).order('id').limit(500)
      const { data: found, error } = await (lastId.current && !all ? query.gt('id', lastId.current) : query)
      if (error || !pair.current) {
        setMessagesStatus((s) => (s === 'loading' ? 'error' : s))
        return
      }
      const rows = await openRows(found, pair.current)
      setMessagesStatus('ready')
      if (all && lastId.current) {
        // A full reload after the live connection came back: take the database's copy of everything.
        if (rows.length) lastId.current = rows[rows.length - 1].id
        setMessages(rows.filter((r) => !hiddenIds.current.has(r.id)))
        needGames(rows.map((r) => r.game_id))
        return
      }
      addMessages(rows, { first: lastId.current === 0 })
    },
    [id, addMessages, needGames, openRows],
  )

  // Timers and the live connection always call the newest versions of these.
  const loadRef = useRef(loadMessages)
  loadRef.current = loadMessages
  const addRef = useRef(addMessages)
  addRef.current = addMessages
  const changeRef = useRef(changeMessages)
  changeRef.current = changeMessages
  const liveRef = useRef(false)
  liveRef.current = Boolean(inbox?.live)

  useEffect(() => {
    if (!me || !pairKey) return
    loadRef.current()
    markRead?.(id)
    const stop = inbox?.onMessage(async (row, type) => {
      if (row.conversation_id !== id || !pair.current) return
      const shown = await openRows([row], pair.current)
      if (type === 'UPDATE') changeRef.current(shown)
      else addRef.current(shown)
    })
    const timer = setInterval(() => {
      if (document.visibilityState !== 'visible') return
      const wait = liveRef.current ? CHECK_WHILE_LIVE_MS : CHECK_MS
      if (Date.now() - lastCheck.current >= wait - 100) loadRef.current()
    }, CHECK_MS)
    return () => {
      stop?.()
      clearInterval(timer)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, me, pairKey])

  // After the live connection comes back, reload everything: new messages, and any edits or
  // deletions that happened while it was down.
  const liveSince = inbox?.liveSince
  useEffect(() => {
    if (liveSince > 1) loadRef.current({ all: true })
  }, [liveSince])

  // Shared games stay current: spots, cancellations and times arrive live, and the card's
  // "Started" and "Finished" follow the clock.
  const liveGames = Object.keys(games)
    .filter((g) => games[g])
    .sort()
    .slice(0, LIVE_GAMES)
    .join(',')
  const channelCount = useRef(0)
  useEffect(() => {
    if (!liveGames) return
    channelCount.current += 1
    const channel = supabase
      .channel(`chat-games-${id}-${channelCount.current}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'games', filter: `id=in.(${liveGames})` }, (change) => {
        const row = change.new
        setGames((prev) => (prev[row.id] ? { ...prev, [row.id]: { ...prev[row.id], ...row } } : prev))
        loadYou([row.id])
      })
      .subscribe()
    return () => {
      supabase.removeChannel(channel)
    }
  }, [id, liveGames, loadYou])
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60000)
    return () => clearInterval(timer)
  }, [])

  // Links for the photos in the chat, fetched in batches. A link that stops working (after an
  // hour) is renewed once.
  const photoKey = messages
    .flatMap((m) => (m.deleted_at || m.sealed ? [] : m.photo_paths || []))
    .filter((p) => !links[p] && !p.endsWith('.vbin'))
    .join(',')
  const photoKeys = useRef({})
  photoKeys.current = Object.assign({}, ...messages.map((m) => m.photo_keys || {}))
  useEffect(() => {
    if (!photoKey) return
    let stop = false
    photoLinks(photoKey.split(','), photoKeys.current).then((found) => {
      if (stop) return
      setLinks((prev) => ({ ...prev, ...Object.fromEntries(Object.entries(found).filter(([, url]) => url)) }))
    })
    return () => {
      stop = true
    }
  }, [photoKey])
  const brokenPhoto = useCallback((path) => {
    if (broken.current.has(path)) return
    broken.current.add(path)
    forgetPhotoLink(path)
    photoLinks([path], photoKeys.current).then((found) => found[path] && setLinks((prev) => ({ ...prev, [path]: found[path] })))
  }, [])
  // Previews of photos you picked are freed when the chat closes.
  useEffect(() => () => previews.current.forEach((u) => URL.revokeObjectURL(u)), [])

  // Whether the larger store is set up, which is what makes videos possible.
  useEffect(() => {
    let stop = false
    mediaStatus().then((found) => !stop && setStore(found))
    return () => {
      stop = true
    }
  }, [])

  // One video goes by itself in a message. It's shrunk here on the phone before anything is uploaded.
  async function addVideo(file) {
    setSendError('')
    if (picked.length) {
      setSendError('Send a video by itself, without photos.')
      return
    }
    const mine = crypto.randomUUID()
    setClip({ id: mine, state: 'shrinking', progress: 0, out: null, preview: null })
    try {
      const { shrinkVideo } = await import('../lib/video.js')
      const out = await shrinkVideo(file, { onProgress: (p) => setClip((c) => (c?.id === mine ? { ...c, progress: p } : c)) })
      const preview = out.poster ? URL.createObjectURL(out.poster) : null
      if (preview) previews.current.push(preview)
      setClip((c) => (c?.id === mine ? { id: mine, state: 'ready', progress: 1, out, preview } : c))
      focusBox()
    } catch (e) {
      setClip((c) => (c?.id === mine ? null : c))
      setSendError(e?.name === 'VideoProblem' ? e.message : "That video couldn't be opened. Try a different one.")
    }
  }

  async function addPhotos(files) {
    const all = [...(files || [])]
    const video = all.find((f) => f.type.startsWith('video/'))
    if (video && store.videos) return addVideo(video)
    const list = all.filter((f) => !f.type.startsWith('video/'))
    if (!list.length) return
    if (clip) {
      setSendError('Send a video by itself, without photos.')
      return
    }
    setSendError('')
    const room = MAX_CHAT_PHOTOS - picked.length
    if (list.length > room) setSendError(`You can send up to ${MAX_CHAT_PHOTOS} photos at a time.`)
    setPreparing(true)
    const ready = []
    for (const file of list.slice(0, Math.max(room, 0))) {
      try {
        const blob = await shrinkPhoto(file)
        const preview = URL.createObjectURL(blob)
        previews.current.push(preview)
        ready.push({ id: crypto.randomUUID(), blob, preview })
      } catch (e) {
        setSendError(PHOTO_ERRORS[e.message] || "That photo couldn't be opened. Try a JPG or PNG.")
      }
    }
    setPreparing(false)
    if (ready.length) {
      setPicked((prev) => [...prev, ...ready].slice(0, MAX_CHAT_PHOTOS))
      focusBox()
    }
  }

  // Keep the newest message in view, including when game details load in after the messages.
  // If you've scrolled up to read, it stays where you are.
  useLayoutEffect(() => {
    const el = listRef.current
    if (el && atBottom.current) el.scrollTop = el.scrollHeight
  }, [messages, games])

  const say = useCallback((text) => {
    setToast(text)
    clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => setToast(''), 2600)
  }, [])
  useEffect(() => () => clearTimeout(toastTimer.current), [])

  const focusBox = () => setTimeout(() => box.current?.focus(), 0)

  function stopEditing() {
    setEditing(null)
    setDraft(savedDraft.current)
    savedDraft.current = ''
  }

  function stopSelecting() {
    setSelecting(false)
    setSelected([])
  }

  // Escape steps back out of selecting, editing or replying, unless a menu or sheet is open
  // (they close themselves).
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== 'Escape' || menu || toDelete || toForward || picking || viewer) return
      if (selecting) stopSelecting()
      else if (editing) stopEditing()
      else if (replyTo) setReplyTo(null)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  })

  async function send(e) {
    e?.preventDefault()
    const body = draft.trim()
    if ((!body && !((attach || picked.length || clip) && !editing)) || sending || preparing || clip?.state === 'shrinking') return
    setSending(true)
    setSendError('')
    if (editing) {
      // The new words are locked again. The game and any photos stay as they were.
      const gameId = linkedGameId(body) || editing.game_id || null
      const payload = {
        t: body,
        ...(gameId ? { g: gameId } : {}),
        ...(editing.photo_keys ? { p: Object.entries(editing.photo_keys).map(([path, k]) => ({ path, ...k })) } : {}),
        ...(editing.video ? { v: editing.video } : {}),
      }
      const { error } = await keys.sealAndSend(chat, payload, (sealed) =>
        supabase.rpc('edit_message', { p_message_id: editing.id, p_body: sealed.body, p_enc: sealed.enc }),
      )
      setSending(false)
      if (error) {
        setSendError(friendlyDbError(error, "Your change didn't save. Try again."))
        return
      }
      changeMessages([{ id: editing.id, body, game_id: gameId, edited_at: new Date().toISOString() }])
      needGames([gameId])
      stopEditing()
      inbox?.reload()
      return
    }
    const reply = replyTo?.id ?? null
    const gameId = attach?.id || linkedGameId(body) || null
    let photos = []
    if (picked.length) {
      const left = await photosLeftToday()
      if (left !== null && left < picked.length) {
        setSending(false)
        setSendError(left === 0 ? "You've sent the most photos for today. Try again tomorrow." : `You can send ${left} more ${left === 1 ? 'photo' : 'photos'} today.`)
        return
      }
      try {
        photos = await uploadChatPhotos(id, me, picked.map((x) => x.blob))
      } catch {
        setSending(false)
        setSendError("Your photos didn't upload. Check your connection and try again.")
        return
      }
    }
    // A video goes up as two locked files: a small still picture first, then the video itself.
    let video = null
    if (clip) {
      const done = []
      try {
        setUploading(0)
        const poster = clip.out.poster ? await uploadMedia(id, 'poster', clip.out.poster) : null
        if (poster) done.push(poster)
        const file = await uploadMedia(id, 'video', clip.out.blob, setUploading)
        photos = done
        video = {
          path: file.path,
          k: file.k,
          iv: file.iv,
          d: Math.round(clip.out.duration * 10) / 10,
          w: clip.out.width,
          h: clip.out.height,
          type: clip.out.type,
          poster: poster?.path || null,
        }
      } catch (e) {
        removeUnsentPhotos(done.map((x) => x.path))
        setUploading(null)
        setSending(false)
        setSendError(e instanceof MediaProblem ? e.message : "Your video didn't upload. Check your connection and try again.")
        return
      }
      setUploading(null)
    }
    const paths = [...photos.map((x) => x.path), ...(video ? [video.path] : [])]
    const payload = { t: body, ...(gameId ? { g: gameId } : {}), ...(photos.length ? { p: photos } : {}), ...(video ? { v: video } : {}) }
    let sent = null
    const { data: newId, error } = await keys.sealAndSend(chat, payload, (sealed) => {
      sent = sealed
      return supabase.rpc('send_message', {
        p_conversation_id: id,
        p_body: sealed.body,
        p_enc: sealed.enc,
        p_reply_to: reply,
        p_photo_paths: paths.length ? paths : null,
      })
    })
    setSending(false)
    if (error) {
      removeUnsentPhotos(paths)
      setSendError(friendlyDbError(error, "Your message didn't send. Try again."))
      return
    }
    // Your own photos show straight away from the copies already in the browser.
    if (video) {
      rememberOpenedVideo(video.path, URL.createObjectURL(clip.out.blob))
      if (video.poster && clip.preview) {
        rememberOpenedPhoto(video.poster, clip.preview)
        setLinks((prev) => ({ ...prev, [video.poster]: clip.preview }))
      }
    } else if (paths.length) {
      paths.forEach((path, i) => rememberOpenedPhoto(path, picked[i].preview))
      setLinks((prev) => ({ ...prev, ...Object.fromEntries(paths.map((path, i) => [path, picked[i].preview])) }))
    }
    setPicked([])
    setClip(null)
    setDraft('')
    setReplyTo(null)
    setAttach(null)
    atBottom.current = true
    if (typeof newId === 'number') {
      addMessages([
        {
          id: newId,
          conversation_id: id,
          sender_id: me,
          kind: 'text',
          body,
          enc: sent?.enc || null,
          created_at: new Date().toISOString(),
          game_id: gameId,
          reply_to: reply,
          edited_at: null,
          deleted_at: null,
          forwarded: false,
          photo_paths: paths,
          photo_keys: photos.length ? Object.fromEntries(photos.map((x) => [x.path, { k: x.k, iv: x.iv }])) : null,
          video,
          photos_expired_at: null,
          sealed: false,
        },
      ])
    }
    loadMessages()
    inbox?.reload()
  }

  // What a report shares: the other person's last 5 messages and your replies between them.
  async function reportEvidence() {
    const { data: rows } = await supabase
      .from('messages')
      .select('id, sender_id, kind, enc, deleted_at')
      .eq('conversation_id', id)
      .eq('kind', 'text')
      .is('deleted_at', null)
      .not('enc', 'is', null)
      .order('id', { ascending: false })
      .limit(60)
    const list = rows || []
    // Start from their newest message: your own messages after it aren't what you're reporting.
    const first = list.findIndex((r) => r.sender_id !== me)
    const chosen = []
    let theirs = 0
    for (const row of first < 0 ? [] : list.slice(first)) {
      if (theirs >= REPORT_THEIRS || chosen.length >= REPORT_MAX) break
      chosen.push(row)
      if (row.sender_id !== me) theirs += 1
    }
    return keys.reportKeys(chosen, chat)
  }

  async function act(action, fallback) {
    setBusy(true)
    setActionError('')
    const { error } = await action()
    setBusy(false)
    if (error) setActionError(friendlyDbError(error, fallback))
    return !error
  }

  async function answerJoin(requestId, accept) {
    const ok = await act(() => supabase.rpc('respond_to_request', { p_request_id: requestId, p_accept: accept }), "That didn't go through. Try again.")
    if (!ok) return
    await Promise.all([loadMessages(), loadJoinRequests(), data.reload()])
    inbox?.reload()
  }

  async function answerMessageRequest(accept) {
    const ok = await act(() => supabase.rpc('answer_chat_request', { p_conversation_id: id, p_accept: accept }), "That didn't go through. Try again.")
    if (!ok) return
    inbox?.setView('chats')
    await inbox?.reload()
    if (accept) setAccepted(true)
    else navigate('/inbox', { replace: true })
  }

  // Scrolls to the message a reply points at and lights it up for a moment.
  function jumpTo(messageId) {
    const el = document.getElementById(`msg-${messageId}`)
    if (!el) {
      say("That message isn't loaded here.")
      return
    }
    el.scrollIntoView({ block: 'center', behavior: 'smooth' })
    setFlash(messageId)
    setTimeout(() => setFlash((f) => (f === messageId ? null : f)), 1600)
  }

  function toggleSelected(m) {
    setSelected((list) => {
      const next = list.includes(m.id) ? list.filter((x) => x !== m.id) : list.length < 100 ? [...list, m.id] : list
      if (next.length === 0) setSelecting(false)
      return next
    })
  }

  async function copyMessages(list) {
    const texts = list.filter((m) => !m.deleted_at && (m.body || m.game_id))
    if (!texts.length) return
    const name = (m) => (m.sender_id === me ? auth.profile?.display_name || 'You' : chat.otherName)
    const text = texts.length === 1 ? copyable(texts[0]) : texts.map((m) => `${name(m)}: ${copyable(m)}`).join('\n')
    const ok = await copyText(text)
    say(ok ? (texts.length === 1 ? 'Copied' : `Copied ${texts.length} messages`) : "Couldn't copy. Try selecting the text instead.")
  }

  function startForward(list) {
    const texts = list.filter((m) => !m.deleted_at && !m.sealed && !m.photo_paths?.length)
    if (!texts.length) {
      say("Photos can't be forwarded. They stay in the chat they were sent in.")
      return
    }
    if (texts.length < list.filter((m) => !m.deleted_at && !m.sealed).length) say('Photos stay behind. The other messages are ready to forward.')
    if (texts.length > MAX_FORWARD) {
      say(`Forward up to ${MAX_FORWARD} messages at a time.`)
      return
    }
    setToForward(texts)
  }

  if (!auth.ready) return null
  if (chatStatus === 'loading')
    return (
      <div className="chat-page">
        <div className="skeleton" />
      </div>
    )
  if (chatStatus !== 'ready' || !chat) {
    return (
      <div className="chat-page">
        <p>{chatStatus === 'error' ? "We couldn't load this chat. Check your connection and try again." : "This chat doesn't exist, or it isn't yours."}</p>
        <Link className="btn btn-secondary" to="/inbox" style={{ alignSelf: 'flex-start' }}>
          Back to Inbox
        </Link>
      </div>
    )
  }

  const iBlocked = blocks.isBlocked(chat.otherId)
  const canWrite = !iBlocked && !chat.isRequest && !chat.waiting
  const today = new Date(now)
  const byId = new Map(messages.map((m) => [m.id, m]))
  const nameFor = (m) => (m?.sender_id === me ? 'You' : chat.otherName)
  // Pending requests on a game that's still on, where one of you organizes and the other asked.
  const waitingJoins = joinRequests.filter((r) => {
    const g = games[r.game_id]
    const organizer = r.player_id === me ? chat.otherId : me
    return g && g.organizer_id === organizer && g.status === 'open' && new Date(g.starts_at) > today
  })
  const chosen = messages.filter((m) => selected.includes(m.id))
  const chosenLive = chosen.filter((m) => !m.deleted_at)

  // The actions offered for one message.
  function menuItems(m) {
    const deleted = Boolean(m.deleted_at)
    const mine = m.sender_id === me
    const items = []
    if (!deleted && canWrite) {
      items.push({
        label: 'Reply',
        icon: <ReplyIcon />,
        onSelect: () => {
          if (editing) stopEditing()
          setReplyTo(m)
          focusBox()
        },
      })
    }
    if (!deleted && (m.body || m.game_id)) items.push({ label: 'Copy', icon: <CopyIcon />, onSelect: () => copyMessages([m]) })
    if (!deleted && mine && canWrite && m.enc && !m.sealed && Date.now() - new Date(m.created_at).getTime() < EDIT_MS) {
      items.push({
        label: 'Edit',
        icon: <EditIcon width={20} height={20} />,
        onSelect: () => {
          if (!editing) savedDraft.current = draft
          setReplyTo(null)
          setEditing(m)
          setDraft(m.body)
          focusBox()
        },
      })
    }
    if (!deleted && !m.sealed && !m.photo_paths?.length) items.push({ label: 'Forward', icon: <ForwardIcon />, onSelect: () => startForward([m]) })
    items.push({
      label: 'Select',
      icon: <SelectIcon />,
      onSelect: () => {
        setSelecting(true)
        setSelected([m.id])
      },
    })
    items.push({ label: 'Delete', icon: <TrashIcon />, danger: true, onSelect: () => setToDelete([m]) })
    return items
  }

  let lastDay = null
  let lastEvent = null
  const firstSealedId = messages.find((m) => m.enc)?.id
  const hadPlain = messages.some((m) => m.kind === 'text' && !m.enc && !m.deleted_at && m.id < firstSealedId)

  return (
    <div className="chat-page">
      <Link className="btn-text phone-only chat-back" to="/inbox">
        <BackIcon />
        Inbox
      </Link>
      <header className="chat-head">
        <span className="avatar" aria-hidden="true">
          {initialsOf(chat.otherName)}
        </span>
        <h1 className="chat-title">
          <PlayerName id={chat.otherId} name={chat.otherName} courtId={chat.otherCourtId} courtName={chat.otherCourtName} />
        </h1>
      </header>

      {waitingJoins.map((r) => {
        const game = games[r.game_id]
        const iOrganize = r.player_id !== me
        return (
          <div key={r.id} className="request-banner" role="status">
            <span>
              {iOrganize ? `${chat.otherName} wants to join ` : 'Your request to join '}
              <Link to={`/games/${game.id}`}>{gameLine(game)}</Link>
              {iOrganize ? '.' : ` is waiting for ${chat.otherName}.`}
            </span>
            {iOrganize && (
              <span className="request-actions">
                <button type="button" className="btn btn-primary btn-small" onClick={() => answerJoin(r.id, true)} disabled={busy}>
                  Accept
                </button>
                <button type="button" className="btn btn-secondary btn-small" onClick={() => answerJoin(r.id, false)} disabled={busy}>
                  Decline
                </button>
              </span>
            )}
          </div>
        )
      })}

      <ol
        className={selecting ? 'messages selecting' : 'messages'}
        aria-label="Messages"
        aria-live="polite"
        ref={listRef}
        onScroll={(e) => {
          const el = e.currentTarget
          atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80
        }}
      >
        <li className="chat-safety">Meet at the court. Don't share your home address, and never send money before the game.</li>
        <li className="chat-e2ee">Messages and photos here are end to end encrypted. Only you and {chat.otherName} can read them.</li>
        {messagesStatus === 'loading' && <li className="muted">Loading messages…</li>}
        {messagesStatus === 'error' && <li className="form-error">We couldn't load messages. They'll appear when the connection is back.</li>}
        {messages.map((m) => {
          const mine = m.sender_id === me
          const at = new Date(m.created_at)
          const day = dayKey(at)
          const divider =
            day !== lastDay ? (
              <li key={`day-${day}`} className="day-divider" role="separator">
                <span>{dividerLabel(at, today)}</span>
              </li>
            ) : null
          lastDay = day
          // Where a chat that started before encryption switches over.
          const switched =
            m.id === firstSealedId && hadPlain ? (
              <li key="e2ee-start" className="day-divider e2ee-divider" role="separator">
                <span>Messages from here on are end to end encrypted</span>
              </li>
            ) : null
          if (m.kind === 'text') {
            const replied = m.reply_to ? byId.get(m.reply_to) : null
            return [
              divider,
              switched,
              <Message
                key={m.id}
                m={m}
                mine={mine}
                name={chat.otherName}
                replied={replied}
                repliedName={replied ? nameFor(replied) : 'Reply'}
                selecting={selecting}
                selected={selected.includes(m.id)}
                expanded={expanded === m.id}
                flash={flash === m.id}
                menuOpen={menu?.m.id === m.id}
                links={links}
                clean={clean}
                onPhoto={(x, i) => setViewer({ m: x, index: i })}
                onBrokenPhoto={brokenPhoto}
                game={m.game_id ? games[m.game_id] : null}
                you={m.game_id ? (games[m.game_id]?.organizer_id === me ? 'organizer' : you[m.game_id]) : null}
                now={now}
                onTap={(x) => (selecting ? toggleSelected(x) : setExpanded((e) => (e === x.id ? null : x.id)))}
                onMenu={(x, anchor) => {
                  if (selecting) toggleSelected(x)
                  else setMenu({ m: x, anchor })
                }}
                onJump={jumpTo}
              />,
            ]
          }
          const game = m.game_id ? games[m.game_id] : null
          const custom = m.kind === 'game_cancelled' && m.body
          // Name the game once per run of updates about it, not on every line.
          const showGame = m.game_id && lastEvent?.game_id !== m.game_id
          lastEvent = m
          return [
            divider,
            <li key={m.id} className="chat-event">
              <span>{custom ? clean(m.body) : eventText(m.kind, mine, chat.otherName, m.game_id)}</span>
              {showGame && (
                <Link className="chat-game-link" to={`/games/${m.game_id}`}>
                  {game ? gameLine(game) : 'See the game'}
                </Link>
              )}
              {m.kind === 'request' && m.body && <span className={mine ? 'bubble mine' : 'bubble'}>{clean(m.body)}</span>}
            </li>,
          ]
        })}
      </ol>

      {actionError && (
        <p className="form-error" role="alert">
          {actionError}
        </p>
      )}

      {selecting ? (
        <div className="select-bar" role="toolbar" aria-label="Selected messages">
          <strong>{selected.length} selected</strong>
          <button type="button" className="btn btn-secondary btn-small" onClick={() => copyMessages(chosen)} disabled={!chosenLive.length}>
            Copy
          </button>
          <button type="button" className="btn btn-secondary btn-small" onClick={() => startForward(chosen)} disabled={!chosenLive.length}>
            Forward
          </button>
          <button type="button" className="btn btn-secondary btn-small btn-quiet-danger" onClick={() => setToDelete(chosen)} disabled={!chosen.length}>
            Delete
          </button>
          <button type="button" className="btn-text" onClick={stopSelecting}>
            Cancel
          </button>
        </div>
      ) : iBlocked ? (
        <div className="note-dashed blocked-note" role="status">
          <span>You blocked {chat.otherName}, so messages are off in this chat.</span>
          <BlockButton playerId={chat.otherId} name={chat.otherName} compact />
        </div>
      ) : chat.isRequest ? (
        <div className="message-request" role="region" aria-label="Message request">
          <p>
            <strong>{chat.otherName} wants to message you.</strong> They can't send more until you accept. If you delete it, they aren't told.
          </p>
          <div className="request-actions">
            <button type="button" className="btn btn-primary" onClick={() => answerMessageRequest(true)} disabled={busy}>
              Accept
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => answerMessageRequest(false)} disabled={busy}>
              Delete
            </button>
          </div>
          <div className="request-actions">
            <BlockButton playerId={chat.otherId} name={chat.otherName} compact />
            <ReportButton kind="chat" targetId={chat.id} compact evidence={reportEvidence} otherName={chat.otherName} />
          </div>
        </div>
      ) : chat.waiting ? (
        <p className="note-dashed" role="status">
          Message request sent. You can send more once {chat.otherName} accepts.
        </p>
      ) : (
        <div className="composer-wrap">
          {picked.length > 0 && !editing && (
            <div className="composer-photos" aria-label="Photos to send">
              {picked.map((x, i) => (
                <span key={x.id} className="composer-photo">
                  <img src={x.preview} alt={`Photo ${i + 1} to send`} />
                  <button
                    type="button"
                    className="composer-photo-remove"
                    aria-label={`Remove photo ${i + 1}`}
                    onClick={() => setPicked((prev) => prev.filter((y) => y.id !== x.id))}
                  >
                    <CloseIcon width={14} height={14} />
                  </button>
                </span>
              ))}
              {preparing && <span className="composer-photo wait">Preparing…</span>}
            </div>
          )}
          {picked.length === 0 && preparing && <p className="field-help">Preparing your photo…</p>}
          {clip && !editing && (
            <div className="composer-photos" aria-label="Video to send">
              <span className="composer-photo composer-video">
                {clip.preview ? <img src={clip.preview} alt="Video to send" /> : <span className="chat-photo-wait" aria-hidden="true" />}
                {clip.state === 'ready' && <span className="chat-video-length">{clock(clip.out.duration)}</span>}
                {!sending && (
                  <button type="button" className="composer-photo-remove" aria-label="Remove the video" onClick={() => setClip(null)}>
                    <CloseIcon width={14} height={14} />
                  </button>
                )}
              </span>
              <span className="composer-video-note" role="status">
                {clip.state === 'shrinking'
                  ? `Getting your video ready… ${Math.round(clip.progress * 100)}%`
                  : uploading !== null
                    ? `Sending… ${Math.round(uploading * 100)}%`
                    : clip.out.silent
                      ? 'Ready to send. This phone couldn’t keep the sound.'
                      : `Ready to send · ${(clip.out.blob.size / 1048576).toFixed(1)} MB`}
              </span>
            </div>
          )}
          {attach && !editing && (
            <div className="composer-context">
              <span className="composer-context-text">
                <strong>Sharing a game</strong>
                <span>
                  {attach.format} · {attach.day}, {attach.time}
                </span>
              </span>
              <button type="button" className="icon-btn" aria-label="Remove the game" onClick={() => setAttach(null)}>
                <CloseIcon />
              </button>
            </div>
          )}
          {(replyTo || editing) && (
            <div className="composer-context">
              <span className="composer-context-text">
                <strong>{editing ? 'Editing message' : `Replying to ${replyTo.sender_id === me ? 'yourself' : chat.otherName}`}</strong>
                <span>{snippet(editing || replyTo, clean)}</span>
              </span>
              <button type="button" className="icon-btn" aria-label={editing ? 'Stop editing' : 'Stop replying'} onClick={() => (editing ? stopEditing() : setReplyTo(null))}>
                <CloseIcon />
              </button>
            </div>
          )}
          <form className="composer" onSubmit={send}>
            {!editing && (
              <span className="composer-tools">
                <button
                  type="button"
                  className="icon-btn composer-share"
                  aria-label={store.videos ? 'Add photos or a video' : 'Add photos'}
                  title={store.videos ? 'Add photos or a video' : 'Add photos'}
                  disabled={preparing || sending || Boolean(clip) || picked.length >= MAX_CHAT_PHOTOS}
                  onClick={() => fileInput.current?.click()}
                >
                  <PhotoIcon />
                </button>
                <input
                  ref={fileInput}
                  type="file"
                  accept={store.videos ? 'image/*,video/*' : 'image/*'}
                  multiple
                  hidden
                  aria-label={store.videos ? 'Choose photos or a video' : 'Choose photos'}
                  onChange={(e) => {
                    addPhotos(e.target.files)
                    e.target.value = ''
                  }}
                />
                <button type="button" className="icon-btn composer-share" aria-label="Share a game" title="Share a game" onClick={() => setPicking(true)}>
                  <BallIcon />
                </button>
              </span>
            )}
            <label htmlFor="chat-draft" className="visually-hidden">
              {editing ? 'Edit your message' : `Message ${chat.otherName}`}
            </label>
            <textarea
              id="chat-draft"
              ref={box}
              rows={2}
              value={draft}
              maxLength={MAX_LENGTH}
              placeholder={(attach || picked.length || clip) && !editing ? 'Add a note (optional)' : `Message ${chat.otherName}`}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) send(e)
              }}
            />
            <button type="submit" className="btn btn-primary" disabled={sending || preparing || clip?.state === 'shrinking' || (!draft.trim() && !((attach || picked.length || clip) && !editing))}>
              {sending ? (editing ? 'Saving…' : 'Sending…') : editing ? 'Save' : 'Send'}
            </button>
          </form>
        </div>
      )}
      {draft.length > MAX_LENGTH - 100 && <p className="field-help">{MAX_LENGTH - draft.length} characters left</p>}
      {sendError && (
        <p className="form-error" role="alert">
          {sendError}
        </p>
      )}
      {!chat.isRequest && !selecting && (
        <details className="chat-more">
          <summary>Safety options</summary>
          {!iBlocked && <BlockButton playerId={chat.otherId} name={chat.otherName} compact />}
          <ReportButton kind="chat" targetId={chat.id} compact evidence={reportEvidence} otherName={chat.otherName} />
        </details>
      )}

      {menu && (
        <MessageMenu
          anchor={menu.anchor}
          title={menu.m.sender_id === me ? 'Your message' : `Message from ${chat.otherName}`}
          detail={`${fullStamp(new Date(menu.m.created_at))}${menu.m.edited_at && !menu.m.deleted_at ? ` · Edited at ${shortTime(new Date(menu.m.edited_at))}` : ''}`}
          items={menuItems(menu.m)}
          alignRight={menu.m.sender_id === me}
          onClose={() => setMenu(null)}
        />
      )}
      {toDelete && (
        <DeleteSheet
          messages={toDelete}
          me={me}
          onClose={() => setToDelete(null)}
          onDone={(forEveryone) => {
            const ids = toDelete.map((m) => m.id)
            if (forEveryone) changeMessages(ids.map((x) => ({ id: x, body: '', deleted_at: new Date().toISOString() })))
            else {
              ids.forEach((x) => hiddenIds.current.add(x))
              setMessages((prev) => prev.filter((m) => !ids.includes(m.id)))
            }
            if (editing && ids.includes(editing.id)) stopEditing()
            if (replyTo && ids.includes(replyTo.id)) setReplyTo(null)
            setToDelete(null)
            stopSelecting()
            say(ids.length === 1 ? 'Message deleted' : `${ids.length} messages deleted`)
            inbox?.reload()
          }}
        />
      )}
      {toForward && (
        <ForwardSheet
          messages={toForward}
          onClose={() => setToForward(null)}
          onDone={(count) => {
            setToForward(null)
            stopSelecting()
            say(count === 1 ? 'Forwarded' : `Forwarded to ${count} chats`)
            loadMessages()
          }}
        />
      )}
      {viewer && (
        <PhotoViewer
          urls={viewer.m.photo_paths.map((path) => links[path] || cachedPhotoLink(path))}
          index={viewer.index}
          title={viewer.m.sender_id === me ? 'Your photo' : `Photo from ${chat.otherName}`}
          onIndex={(i) => setViewer((v) => ({ ...v, index: i }))}
          onClose={() => setViewer(null)}
        />
      )}
      {picking && (
        <PickGameSheet
          onClose={() => setPicking(false)}
          onPick={(g) => {
            setPicking(false)
            setAttach(g)
            focusBox()
          }}
        />
      )}
      <p className={toast ? 'chat-toast on' : 'chat-toast'} role="status" aria-live="polite">
        {toast}
      </p>
    </div>
  )
}
