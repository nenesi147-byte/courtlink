import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { supabase } from './supabase.js'
import { useAuth } from './auth.jsx'
import {
  chatKey,
  e2eeSupported,
  loadLocal,
  loadPending,
  lockForDevice,
  lockWithRecoveryKey,
  linkCode,
  messageKey,
  newIdentity,
  newLinkRequest,
  newRecoveryKey,
  openFromDevice,
  openMessage,
  removeLocal,
  sameKey,
  saveLocal,
  savePending,
  removePending,
  sealMessage,
  toB64,
  unlockWithRecoveryKey,
} from './e2ee.js'

// Your chat key on this device, and everything that locks and opens messages with it.
// The first time an adult account is used, a key is made here and a recovery key is shown once.
// On another device, the chats stay closed until that device gets the key: from the recovery key,
// or from a device that already has it.
//
// status: 'off' (signed out, a teen who isn't approved yet, or still loading the profile), 'plain' (an approved
// teen: chats work without a key), 'loading', 'ready',
// 'locked' (this device needs the key), 'unsupported' (very old browser) or 'error'.

const KeysContext = createContext(null)
const ACTIVE_TTL_MS = 5 * 60 * 1000
const LINK_POLL_MS = 2000
const LINK_LIFE_MS = 10 * 60 * 1000
const CHANNEL = 'courtlink-keys'

export const KEYS_CHANGED = /Keys in this chat changed/i

// Runs fn while holding a lock shared by every CourtLink tab in this browser, so two tabs never
// make two keys at once.
function withTabLock(name, fn) {
  if (navigator.locks?.request) return navigator.locks.request(name, fn)
  return fn()
}

export function KeysProvider({ children }) {
  const auth = useAuth()
  const me = auth.user?.id ?? null
  const adult = auth.profile?.account_type === 'adult'
  // Teens' chats aren't end to end encrypted: there is no key to make, and messages go as plain words
  // that CourtLink's reviewers can read if the chat is reported. A teen only ever chats with other teens.
  const plain = auth.profile?.account_type === 'teen' && auth.profile?.account_status === 'active'
  const [state, setState] = useState({ status: 'off', keyId: null, recovery: null, hasBackup: false })
  const local = useRef(null)
  const publicById = useRef(new Map())
  const activeByUser = useRef(new Map())
  const chatKeys = useRef(new Map())
  const opened = useRef(new Map())
  const channel = useRef(null)

  const reset = () => {
    local.current = null
    activeByUser.current.clear()
    chatKeys.current.clear()
    opened.current.clear()
  }

  const tellOtherTabs = () => channel.current?.postMessage({ user: me })

  const remember = useCallback(async (record) => {
    await saveLocal(me, record)
    local.current = record
    publicById.current.set(record.keyId, record.publicJwk)
    chatKeys.current.clear()
    opened.current.clear()
  }, [me])

  // The account's current public key on CourtLink, or null if it has none yet.
  const fetchMine = useCallback(async () => {
    const { data, error } = await supabase.from('user_keys').select('id, public_key').eq('user_id', me).is('retired_at', null).maybeSingle()
    if (error) throw error
    if (data) publicById.current.set(data.id, data.public_key)
    return data
  }, [me])

  // Saves the copy of a key that its recovery key opens. If this doesn't get through (the page closed, the
  // connection dropped), the record says so and the next visit tries again.
  const backUp = useCallback(async (record) => {
    const backup = await lockWithRecoveryKey(record.privateKey, record.recovery)
    const { error } = await supabase.rpc('save_key_backup', { p_key_id: record.keyId, p_backup: backup })
    if (error) return false
    const done = { ...record, backedUp: true }
    await saveLocal(me, done)
    if (local.current?.keyId === done.keyId) local.current = { ...local.current, backedUp: true }
    return true
  }, [me])

  // Finishes setting up a key CourtLink already has on file as keyId: keeps it on this device, then backs it up.
  const finishKey = useCallback(async (id, keyId) => {
    const recovery = newRecoveryKey()
    const record = { keyId, privateKey: id.privateKey, publicJwk: id.publicJwk, recovery, backedUp: false }
    await remember(record)
    await removePending(me)
    await backUp(record).catch(() => false)
    return { keyId, recovery }
  }, [me, remember, backUp])

  // Makes a key for this account and a recovery key for it. The private half is saved on this device before
  // CourtLink hears about the public half, so stopping part way never leaves a key that no device holds.
  // A key left waiting by an earlier visit is used first, unless the person asked to start fresh.
  const createKey = useCallback(async ({ fresh = false } = {}) => {
    let id = fresh ? null : await loadPending(me)
    if (!id) {
      id = await newIdentity()
      await savePending(me, id)
    }
    const { data: keyId, error } = await supabase.rpc('set_public_key', { p_public: id.publicJwk })
    if (error) throw error
    return finishKey(id, keyId)
  }, [me, finishKey])

  const load = useCallback(async () => {
    if (!me || auth.profileLoading || (!adult && !plain)) {
      reset()
      setState({ status: 'off', keyId: null, recovery: null, hasBackup: false })
      return
    }
    if (plain) {
      reset()
      setState({ status: 'plain', keyId: null, recovery: null, hasBackup: false })
      return
    }
    if (!e2eeSupported) {
      setState({ status: 'unsupported', keyId: null, recovery: null, hasBackup: false })
      return
    }
    setState((s) => (s.status === 'ready' ? s : { ...s, status: 'loading' }))
    try {
      await withTabLock(`courtlink-keys-${me}`, async () => {
        const [mine, saved, waiting] = await Promise.all([fetchMine(), loadLocal(me), loadPending(me)])
        if (!mine) {
          const made = await createKey()
          setState({ status: 'ready', keyId: made.keyId, recovery: made.recovery, hasBackup: true })
          tellOtherTabs()
          return
        }
        if (saved && saved.keyId === mine.id) {
          local.current = saved
          publicById.current.set(saved.keyId, saved.publicJwk)
          setState({ status: 'ready', keyId: saved.keyId, recovery: saved.recovery || null, hasBackup: true })
          // An earlier visit may have ended before the recovery copy was saved. Finish that now.
          if (saved.recovery && saved.backedUp === false) backUp(saved).catch(() => false)
          return
        }
        if (waiting && waiting.publicJwk?.x === mine.public_key?.x && waiting.publicJwk?.y === mine.public_key?.y) {
          // This browser made the account's key, and the page closed before it finished. Carry on from there.
          const made = await finishKey(waiting, mine.id)
          setState({ status: 'ready', keyId: made.keyId, recovery: made.recovery, hasBackup: true })
          tellOtherTabs()
          return
        }
        // A key waiting here that isn't the account's current one is no use to anyone.
        if (waiting) await removePending(me).catch(() => {})
        // This device has no key, or an older one: the chats stay closed until it gets the current key.
        local.current = null
        const { data: backup } = await supabase.rpc('get_key_backup')
        setState({ status: 'locked', keyId: null, recovery: null, hasBackup: Boolean(backup && backup.key_id === mine.id) })
      })
    } catch {
      setState((s) => ({ ...s, status: 'error' }))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me, adult, plain, auth.profileLoading, fetchMine, createKey, finishKey, backUp])

  useEffect(() => {
    load()
  }, [load])

  // When another tab sets up or unlocks this account, this tab follows.
  useEffect(() => {
    if (!me || typeof BroadcastChannel === 'undefined') return
    const ch = new BroadcastChannel(CHANNEL)
    channel.current = ch
    ch.onmessage = (e) => {
      if (e.data?.user === me) {
        reset()
        load()
      }
    }
    return () => {
      ch.close()
      channel.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me, load])

  // ---------- public keys ----------

  const publicKeys = useCallback(async (ids) => {
    const missing = [...new Set(ids.filter((x) => x && !publicById.current.has(x)))]
    if (missing.length) {
      const { data } = await supabase.from('user_keys').select('id, public_key').in('id', missing)
      for (const row of data || []) publicById.current.set(row.id, row.public_key)
    }
  }, [])

  // Each person's current key id, refreshed every few minutes or when a send says keys changed.
  const activeKeys = useCallback(async (userIds, fresh = false) => {
    const now = Date.now()
    const missing = userIds.filter((u) => {
      const hit = activeByUser.current.get(u)
      return fresh || !hit || now - hit.at > ACTIVE_TTL_MS
    })
    if (missing.length) {
      const { data, error } = await supabase.from('user_keys').select('id, user_id, public_key').in('user_id', missing).is('retired_at', null)
      if (error) throw error
      missing.forEach((u) => activeByUser.current.set(u, { id: null, at: now }))
      for (const row of data || []) {
        publicById.current.set(row.id, row.public_key)
        activeByUser.current.set(row.user_id, { id: row.id, at: now })
      }
    }
    return Object.fromEntries(userIds.map((u) => [u, activeByUser.current.get(u)?.id || null]))
  }, [])

  const keyForChat = useCallback(async (theirKeyId, userA, userB) => {
    const mine = local.current
    const cacheKey = `${mine.keyId}|${theirKeyId}|${userA}|${userB}`
    if (!chatKeys.current.has(cacheKey)) {
      const p = (async () => {
        await publicKeys([theirKeyId])
        const jwk = publicById.current.get(theirKeyId)
        if (!jwk) throw new Error('missing key')
        return chatKey(mine.privateKey, jwk, userA, userB)
      })()
      p.catch(() => chatKeys.current.delete(cacheKey))
      chatKeys.current.set(cacheKey, p)
    }
    return chatKeys.current.get(cacheKey)
  }, [publicKeys])

  // ---------- messages ----------

  // The key of one encrypted message, worked out on this device. Null when this device can't.
  const rawKeyFor = useCallback(
    async (row, chat) => {
      const mine = local.current
      if (!mine || !row.enc) return null
      const iAmA = me === chat.userA
      const myKeyId = iAmA ? row.enc.ka : row.enc.kb
      const theirKeyId = iAmA ? row.enc.kb : row.enc.ka
      if (myKeyId !== mine.keyId) return null
      const ck = await keyForChat(theirKeyId, chat.userA, chat.userB)
      return messageKey(ck, row.enc.salt)
    },
    [me, keyForChat],
  )

  // Turns rows from the database into what the chat shows. Encrypted rows get their words, game
  // and photo keys filled in; a row this device can't open is marked sealed.
  const openRows = useCallback(
    async (rows, chat) => {
      if (!rows?.length) return []
      const ids = []
      rows.forEach((r) => r.enc && ids.push(r.enc.ka, r.enc.kb))
      if (ids.length && local.current) await publicKeys(ids).catch(() => {})
      return Promise.all(
        rows.map(async (row) => {
          if (!row.enc) return { ...row, sealed: false, photo_keys: null }
          const cacheKey = `${row.id}:${row.enc.salt}`
          const hit = opened.current.get(cacheKey)
          if (hit) return { ...row, ...hit }
          let shown
          try {
            const raw = await rawKeyFor(row, chat)
            if (!raw) throw new Error('not for this key')
            const payload = await openMessage(raw, { userA: chat.userA, userB: chat.userB, sender: row.sender_id, body: row.body, iv: row.enc.iv })
            shown = {
              body: payload.t,
              game_id: payload.g,
              photo_keys: Object.fromEntries(payload.p.map((x) => [x.path, { k: x.k, iv: x.iv }])),
              sealed: false,
            }
          } catch {
            shown = { body: '', game_id: null, photo_keys: null, sealed: true }
          }
          opened.current.set(cacheKey, shown)
          return { ...row, ...shown }
        }),
      )
    },
    [publicKeys, rawKeyFor],
  )

  // Locks a message for a chat. Throws with a plain sentence if it can't be done.
  const seal = useCallback(
    async (chat, payload, fresh = false) => {
      const mine = local.current
      if (!mine) throw new Error('Set up private chats on this device first.')
      const active = await activeKeys([chat.userA, chat.userB], fresh)
      const myActive = active[me]
      if (myActive !== mine.keyId) {
        load()
        throw new Error('Your chat key changed on another device. Link this device again to keep chatting.')
      }
      const them = me === chat.userA ? chat.userB : chat.userA
      if (!active[them]) {
        throw new Error(`${chat.otherName || 'This player'} hasn't set up private chats yet. You can message them once they open CourtLink.`)
      }
      const ck = await keyForChat(active[them], chat.userA, chat.userB)
      const sealed = await sealMessage(ck, { userA: chat.userA, userB: chat.userB, sender: me }, payload)
      return {
        body: sealed.body,
        enc: { v: 1, salt: sealed.salt, iv: sealed.iv, ka: active[chat.userA], kb: active[chat.userB] },
      }
    },
    [me, activeKeys, keyForChat, load],
  )

  // Seals and sends. If the other person's key changed since it was looked up, looks again and
  // tries once more. call({ body, enc }) returns a Supabase result.
  const sealAndSend = useCallback(
    async (chat, payload, call) => {
      // A teen chat: the words go as they are.
      if (plain) return call({ body: payload.t || '', enc: null })
      let sealed
      try {
        sealed = await seal(chat, payload)
      } catch (e) {
        return { data: null, error: { message: e.message } }
      }
      const first = await call(sealed)
      if (!first.error || !KEYS_CHANGED.test(first.error.message || '')) return first
      try {
        sealed = await seal(chat, payload, true)
      } catch (e) {
        return { data: null, error: { message: e.message } }
      }
      return call(sealed)
    },
    [seal, plain],
  )

  // For a report: the keys of these messages, and nothing else.
  const reportKeys = useCallback(
    async (rows, chat) => {
      const out = []
      for (const row of rows) {
        try {
          const raw = await rawKeyFor(row, chat)
          if (raw) out.push({ message_id: row.id, key: toB64(raw) })
        } catch {
          // A message this device can't open can't be shared either.
        }
      }
      return out
    },
    [rawKeyFor],
  )

  // ---------- getting the key onto this device ----------

  const unlockWithRecovery = useCallback(
    async (text) => {
      const [{ data: backup, error }, mine] = await Promise.all([supabase.rpc('get_key_backup'), fetchMine()])
      if (error || !mine) throw new Error("We couldn't reach CourtLink. Check your connection and try again.")
      if (!backup || backup.key_id !== mine.id) throw new Error("There's no recovery copy of your current key. Use another device, or start fresh.")
      const privateKey = await unlockWithRecoveryKey(backup.backup, text)
      if (!privateKey || !(await sameKey(privateKey, mine.public_key))) throw new Error("That recovery key doesn't match. Check it and try again.")
      await remember({ keyId: mine.id, privateKey, publicJwk: mine.public_key })
      setState({ status: 'ready', keyId: mine.id, recovery: null, hasBackup: true })
      tellOtherTabs()
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [fetchMine, remember],
  )

  // On the new device. Returns the code to show and a promise that settles when the key arrives.
  const startLink = useCallback(async () => {
    const { temp, code } = await newLinkRequest()
    const { data: linkId, error } = await supabase.rpc('start_device_link', { p_temp_public: temp.publicJwk, p_code: code })
    if (error) throw new Error(error.message || "That didn't work. Try again.")
    let stopped = false
    const done = (async () => {
      const until = Date.now() + LINK_LIFE_MS
      while (!stopped && Date.now() < until) {
        await new Promise((r) => setTimeout(r, LINK_POLL_MS))
        if (stopped) return 'cancelled'
        const { data } = await supabase.rpc('collect_device_link', { p_id: linkId })
        if (data?.status === 'expired') return 'expired'
        if (data?.status !== 'ready') continue
        const [privateKey, mine] = await Promise.all([openFromDevice(data.wrapped, temp.privateKey), fetchMine()])
        if (!privateKey || !mine || !(await sameKey(privateKey, mine.public_key))) return 'failed'
        await remember({ keyId: mine.id, privateKey, publicJwk: mine.public_key })
        setState({ status: 'ready', keyId: mine.id, recovery: null, hasBackup: true })
        tellOtherTabs()
        return 'linked'
      }
      return stopped ? 'cancelled' : 'expired'
    })()
    return { code, done, cancel: () => (stopped = true) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fetchMine, remember])

  // On a device that has the key: sends it, locked, to the device showing this code.
  const approveLink = useCallback(async (typed) => {
    const code = String(typed || '').toUpperCase().replace(/[^A-Z0-9]/g, '')
    if (code.length !== 10) throw new Error('The code has 10 letters and numbers. Check it and try again.')
    if (!local.current) throw new Error('This device needs your chat key first.')
    const { data: found, error } = await supabase.rpc('find_device_link', { p_code: code })
    if (error) throw new Error("We couldn't reach CourtLink. Check your connection and try again.")
    if (!found) throw new Error('No device is waiting with that code. Check the code, or start again on the new device.')
    // The code is a fingerprint of the waiting device's key, so a swapped key would show here.
    if ((await linkCode(found.temp_public)) !== code) throw new Error("That code doesn't match. Start again on the new device.")
    const wrapped = await lockForDevice(local.current.privateKey, found.temp_public)
    const { error: e2 } = await supabase.rpc('complete_device_link', { p_id: found.id, p_wrapped: wrapped })
    if (e2) throw new Error(e2.message || "That didn't work. Try again.")
  }, [])

  // A new recovery key replaces the old one. Shown once.
  const makeRecoveryKey = useCallback(async () => {
    const mine = local.current
    if (!mine) throw new Error('This device needs your chat key first.')
    const recovery = newRecoveryKey()
    const backup = await lockWithRecoveryKey(mine.privateKey, recovery)
    const { error } = await supabase.rpc('save_key_backup', { p_key_id: mine.keyId, p_backup: backup })
    if (error) throw new Error("That didn't save. Try again.")
    await remember({ ...mine, recovery: null, backedUp: true })
    setState((s) => ({ ...s, recovery: null }))
    return recovery
  }, [remember])

  // You've saved the recovery key, so this device stops keeping it.
  const dismissRecovery = useCallback(async () => {
    if (local.current) await remember({ ...local.current, recovery: null })
    setState((s) => ({ ...s, recovery: null }))
  }, [remember])

  // A new key for the account. Earlier messages can't be opened afterwards, on any device.
  const startFresh = useCallback(async () => {
    const made = await withTabLock(`courtlink-keys-${me}`, () => createKey({ fresh: true }))
    activeByUser.current.clear()
    setState({ status: 'ready', keyId: made.keyId, recovery: made.recovery, hasBackup: true })
    tellOtherTabs()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me, createKey])

  // Removes the key from this browser, for a shared computer.
  const forgetDevice = useCallback(async () => {
    await removeLocal(me)
    reset()
    await load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me, load])

  const value = useMemo(
    () => ({
      ...state,
      ready: state.status === 'ready' || state.status === 'plain',
      plain: state.status === 'plain',
      reload: load,
      openRows,
      seal,
      sealAndSend,
      reportKeys,
      activeKeys,
      unlockWithRecovery,
      startLink,
      approveLink,
      makeRecoveryKey,
      dismissRecovery,
      startFresh,
      forgetDevice,
    }),
    [state, load, openRows, seal, sealAndSend, reportKeys, activeKeys, unlockWithRecovery, startLink, approveLink, makeRecoveryKey, dismissRecovery, startFresh, forgetDevice],
  )

  return <KeysContext.Provider value={value}>{children}</KeysContext.Provider>
}

export function useKeys() {
  return useContext(KeysContext)
}
