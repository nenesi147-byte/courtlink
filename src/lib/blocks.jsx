import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { supabase } from './supabase.js'
import { useAuth } from './auth.jsx'

// Players you've blocked. Blocking stops messages both ways and stops either of you asking to
// join the other's games. The database enforces it; this list only shapes what you see.

const BlocksContext = createContext(null)

export function BlocksProvider({ children }) {
  const { user } = useAuth()
  const me = user?.id ?? null
  const [list, setList] = useState([])
  const [loaded, setLoaded] = useState(false)

  const load = useCallback(async () => {
    if (!me) {
      setList([])
      setLoaded(true)
      return
    }
    const { data } = await supabase
      .from('blocks')
      .select('blocked_id, created_at, blocked:profiles!blocks_blocked_id_fkey(id, display_name)')
      .order('created_at', { ascending: false })
    setList((data || []).map((row) => ({ id: row.blocked_id, name: row.blocked?.display_name || 'A teen player', at: row.created_at })))
    setLoaded(true)
  }, [me])

  useEffect(() => {
    setLoaded(false)
    load()
  }, [load])

  const block = useCallback(
    async (playerId) => {
      const { error } = await supabase.rpc('block_player', { p_player_id: playerId })
      if (error) throw error
      await load()
    },
    [load]
  )

  const unblock = useCallback(
    async (playerId) => {
      const { error } = await supabase.rpc('unblock_player', { p_player_id: playerId })
      if (error) throw error
      await load()
    },
    [load]
  )

  const value = useMemo(() => {
    const ids = new Set(list.map((b) => b.id))
    return { list, loaded, isBlocked: (id) => Boolean(id && ids.has(id)), block, unblock, reload: load }
  }, [list, loaded, block, unblock, load])

  return <BlocksContext.Provider value={value}>{children}</BlocksContext.Provider>
}

export function useBlocks() {
  return useContext(BlocksContext)
}
