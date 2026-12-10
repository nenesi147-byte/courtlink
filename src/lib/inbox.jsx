import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { supabase } from './supabase.js'
import { useAuth } from './auth.jsx'
import { useKeys } from './keys.jsx'

// Your private chats. Each chat is between two people, and every game they talk about shows up
// inside it. A first message to someone new arrives as a message request.
// New messages come in straight away through Supabase Realtime (a live connection that the
// database uses to say "something changed"). The list also refreshes every minute in case that
// connection drops. Teens have no private chats, so nothing loads for them.
// Messages are end to end encrypted, so the server has no preview of the last message. This
// browser opens each chat's last message itself to show one.

const InboxContext = createContext(null)
const REFRESH_MS = 60000

const PERSON = 'id, display_name, username, home_court_id, home_court_name, photo_path'
export const CHAT_FIELDS =
  'id, user_a, user_b, teen, status, requested_by, last_message_at, last_sender_id, last_message_preview, last_message_id, a_read_at, b_read_at, ' +
  `a:profiles!conversations_user_a_fkey(${PERSON}), b:profiles!conversations_user_b_fkey(${PERSON}), ` +
  'last:messages!conversations_last_message_id_fkey(id, sender_id, kind, body, enc, deleted_at, photo_paths, game_id)'

// The database writes "-infinity" for "never read".
const readTime = (value) => (value && value !== '-infinity' ? new Date(value) : new Date(0))

// The line under a chat's name, from its last message once this browser has opened it.
export function previewOf(m) {
  if (!m) return ''
  if (m.kind === 'removed') return 'Message removed by CourtLink'
  if (m.deleted_at) return 'Message deleted'
  if (m.sealed) return 'Message'
  const text = (m.body || '').trim()
  if (text) return text.length > 120 ? `${text.slice(0, 120)}…` : text
  const photos = m.photo_paths?.length || 0
  if (photos) return photos > 1 ? `${photos} photos` : 'Photo'
  if (m.game_id) return 'Shared a game'
  return ''
}

// What one teen may know about another: username, positions and photo. Other teens' profiles are hidden
// from the ordinary lists, so teen chats get the other person's name this way. Adults get nothing back.
export async function teenCards(ids) {
  const wanted = [...new Set((ids || []).filter(Boolean))]
  if (!wanted.length) return new Map()
  const { data } = await supabase.rpc('teen_cards', { p_ids: wanted.slice(0, 200) })
  return new Map((data || []).map((card) => [card.id, card]))
}

export function toChat(row, me, opened = null, card = null) {
  const iAmA = row.user_a === me
  const other = (iAmA ? row.b : row.a) || card
  const lastAt = new Date(row.last_message_at)
  const pending = row.status !== 'accepted'
  const iAsked = row.requested_by === me
  return {
    id: row.id,
    userA: row.user_a,
    userB: row.user_b,
    otherId: iAmA ? row.user_b : row.user_a,
    otherName: other?.display_name || 'Player',
    otherCourtId: other?.home_court_id || null,
    otherCourtName: other?.home_court_name || null,
    otherPhoto: other?.photo_path || null,
    // A teen chat: both people are under 18, and it isn't end to end encrypted.
    teen: Boolean(row.teen),
    lastAt,
    preview: row.last_message_preview ?? (opened ? previewOf(opened) : row.last?.enc ? '…' : ''),
    lastFromMe: row.last_sender_id === me,
    // Someone new wrote to you and you haven't accepted.
    isRequest: pending && !iAsked,
    // You wrote to someone new and they haven't accepted. If they deleted it, you see the same thing.
    waiting: pending && iAsked,
    unread: row.last_sender_id !== me && lastAt > readTime(iAmA ? row.a_read_at : row.b_read_at),
  }
}

export function InboxProvider({ children }) {
  const { user, isTeen, profile } = useAuth()
  // A teen whose parent hasn't approved yet has no chats.
  const waitingTeen = isTeen && profile?.account_status !== 'active'
  const keys = useKeys()
  const keysReady = Boolean(keys?.ready)
  const openRows = keys?.openRows
  const me = user?.id ?? null
  const [state, setState] = useState({ status: 'idle', chats: [], error: null })
  // Which list the Inbox shows: 'chats' or 'requests'. Kept here so it survives opening a chat.
  const [view, setView] = useState('chats')
  // Goes up by one each time the live connection (re)connects, so open chats can catch up.
  const [liveSince, setLiveSince] = useState(0)
  const [live, setLive] = useState(false)
  const loading = useRef(false)
  const again = useRef(false)
  const waiters = useRef([])
  const listeners = useRef(new Set())
  const soonTimer = useRef(null)

  const load = useCallback(async () => {
    if (!me || waitingTeen) return
    // A load is already running, and it may have read the list before the change this caller is waiting
    // for. So one more runs straight after it, and this caller's promise settles when that one is done.
    if (loading.current) {
      again.current = true
      return new Promise((resolve) => waiters.current.push(resolve))
    }
    loading.current = true
    const { data, error } = await supabase.from('conversations').select(CHAT_FIELDS).order('last_message_at', { ascending: false }).limit(200)
    if (error) setState((s) => ({ ...s, status: s.chats.length ? 'ready' : 'error', error }))
    else {
      const other = (row) => (row.user_a === me ? row.user_b : row.user_a)
      const cards = isTeen ? await teenCards(data.filter((row) => row.teen).map(other)).catch(() => new Map()) : new Map()
      const chats = await Promise.all(
        data.map(async (row) => {
          if (!row.last?.enc || !keysReady) return toChat(row, me, null, cards.get(other(row)))
          const [opened] = await openRows([row.last], { userA: row.user_a, userB: row.user_b })
          return toChat(row, me, opened, cards.get(other(row)))
        }),
      )
      setState({ status: 'ready', chats, error: null })
    }
    loading.current = false
    if (again.current) {
      again.current = false
      const waited = waiters.current
      waiters.current = []
      await load()
      waited.forEach((resolve) => resolve())
    }
  }, [me, isTeen, waitingTeen, keysReady, openRows])

  // Several changes often arrive together (a message and its chat's new preview), so wait a beat.
  const loadSoon = useCallback(() => {
    clearTimeout(soonTimer.current)
    soonTimer.current = setTimeout(load, 250)
  }, [load])

  useEffect(() => {
    setState({ status: me && !waitingTeen ? 'loading' : 'idle', chats: [], error: null })
    setView('chats')
  }, [me, waitingTeen])

  // Loads again once this device's chat key is ready, so previews can be opened.
  useEffect(() => {
    if (!me || waitingTeen) return
    load()
    const tick = () => {
      if (document.visibilityState === 'visible') load()
    }
    const timer = setInterval(tick, REFRESH_MS)
    document.addEventListener('visibilitychange', tick)
    return () => {
      clearInterval(timer)
      clearTimeout(soonTimer.current)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [me, waitingTeen, load])

  // The live connection. The database only sends changes to chats you're in.
  useEffect(() => {
    if (!me || waitingTeen) return
    const channel = supabase
      .channel(`inbox-${me}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, (change) => {
        listeners.current.forEach((fn) => fn(change.new, 'INSERT'))
        loadSoon()
      })
      // Edits and deletions.
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'messages' }, (change) => {
        listeners.current.forEach((fn) => fn(change.new, 'UPDATE'))
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'conversations' }, loadSoon)
      .subscribe((status) => {
        const up = status === 'SUBSCRIBED'
        setLive(up)
        // Anything sent while the connection was down shows up now.
        if (up) {
          setLiveSince((n) => n + 1)
          loadSoon()
        }
      })
    return () => {
      setLive(false)
      supabase.removeChannel(channel)
    }
  }, [me, waitingTeen, loadSoon])

  // Lets an open chat hear about new, edited and deleted messages: fn(row, 'INSERT' or 'UPDATE').
  // Returns a function that stops listening.
  const onMessage = useCallback((fn) => {
    listeners.current.add(fn)
    return () => listeners.current.delete(fn)
  }, [])

  // Marks a chat as read right away on this screen, then tells the database.
  const markRead = useCallback(async (chatId) => {
    setState((s) => ({ ...s, chats: s.chats.map((c) => (c.id === chatId ? { ...c, unread: false } : c)) }))
    await supabase.rpc('mark_chat_read', { p_conversation_id: chatId })
  }, [])

  const value = useMemo(() => {
    const chats = state.chats.filter((c) => !c.isRequest)
    const requests = state.chats.filter((c) => c.isRequest)
    const unreadCount = state.chats.filter((c) => c.unread).length
    const chatWith = (playerId) => state.chats.find((c) => c.otherId === playerId) || null
    const chatById = (chatId) => state.chats.find((c) => c.id === chatId) || null
    return { ...state, chats, requests, unreadCount, reload: load, markRead, chatWith, chatById, onMessage, live, liveSince, view, setView }
  }, [state, load, markRead, onMessage, live, liveSince, view])

  return <InboxContext.Provider value={value}>{children}</InboxContext.Provider>
}

export function useInbox() {
  return useContext(InboxContext)
}

// Turns database messages from functions like request_to_join into plain sentences.
export function friendlyDbError(error, fallback) {
  const text = String(error?.message || '')
  if (/failed to fetch|networkerror|load failed/i.test(text)) return "Couldn't reach CourtLink. Check your connection and try again."
  // Our own database messages are already written for people. Technical ones get the fallback.
  if (/^[A-Z][^{}<>]{5,200}[.!]$/.test(text) && !/violates|permission denied|relation|column|syntax/i.test(text)) return text
  return fallback
}
