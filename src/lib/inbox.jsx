import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { supabase } from './supabase.js'
import { useAuth } from './auth.jsx'

// Your private chats. Each chat is between one game's organizer and one player.
// The list refreshes every 20 seconds while the page is open, so new messages show up
// without a reload. Teens have no private chats, so nothing loads for them.

const InboxContext = createContext(null)
const REFRESH_MS = 20000

export const CHAT_FIELDS =
  'id, game_id, organizer_id, player_id, last_message_at, last_sender_id, last_message_preview, organizer_read_at, player_read_at, ' +
  'game:games(id, starts_at, format, skill, status, court_id), ' +
  'organizer:profiles!conversations_organizer_id_fkey(id, display_name, home_court_id, home_court_name), ' +
  'player:profiles!conversations_player_id_fkey(id, display_name, home_court_id, home_court_name)'

export function toChat(row, me) {
  const iOrganize = row.organizer_id === me
  const other = iOrganize ? row.player : row.organizer
  const myReadAt = new Date(iOrganize ? row.organizer_read_at : row.player_read_at)
  const lastAt = new Date(row.last_message_at)
  return {
    id: row.id,
    gameId: row.game_id,
    game: row.game,
    organizerId: row.organizer_id,
    playerId: row.player_id,
    iOrganize,
    otherId: other?.id || (iOrganize ? row.player_id : row.organizer_id),
    otherName: other?.display_name || 'Player',
    otherCourtId: other?.home_court_id || null,
    otherCourtName: other?.home_court_name || null,
    lastAt,
    preview: row.last_message_preview,
    lastFromMe: row.last_sender_id === me,
    unread: row.last_sender_id !== me && lastAt > myReadAt,
  }
}

export function InboxProvider({ children }) {
  const { user, isTeen } = useAuth()
  const me = user?.id ?? null
  const [state, setState] = useState({ status: 'idle', chats: [], error: null })
  const loading = useRef(false)

  const load = useCallback(async () => {
    if (!me || isTeen || loading.current) return
    loading.current = true
    const { data, error } = await supabase.from('conversations').select(CHAT_FIELDS).order('last_message_at', { ascending: false }).limit(100)
    loading.current = false
    if (error) setState((s) => ({ ...s, status: s.chats.length ? 'ready' : 'error', error }))
    else setState({ status: 'ready', chats: data.map((row) => toChat(row, me)), error: null })
  }, [me, isTeen])

  useEffect(() => {
    setState({ status: me && !isTeen ? 'loading' : 'idle', chats: [], error: null })
    if (!me || isTeen) return
    load()
    const tick = () => {
      if (document.visibilityState === 'visible') load()
    }
    const timer = setInterval(tick, REFRESH_MS)
    document.addEventListener('visibilitychange', tick)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [me, isTeen, load])

  // Marks a chat as read right away on this screen, then tells the database.
  const markRead = useCallback(async (chatId) => {
    setState((s) => ({ ...s, chats: s.chats.map((c) => (c.id === chatId ? { ...c, unread: false } : c)) }))
    await supabase.rpc('mark_chat_read', { p_conversation_id: chatId })
  }, [])

  const value = useMemo(() => {
    const unreadCount = state.chats.filter((c) => c.unread).length
    const chatFor = (gameId, playerId) => state.chats.find((c) => c.gameId === gameId && c.playerId === playerId) || null
    return { ...state, unreadCount, reload: load, markRead, chatFor }
  }, [state, load, markRead])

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
