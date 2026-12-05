import { useEffect, useState } from 'react'
import { supabase } from './supabase.js'

// Usernames: 3 to 20 characters, lower case letters, numbers, full stops and underscores,
// starting and ending with a letter or number. The database makes the final check (taken, reserved).

// The start of every message the database gives for a username it won't accept.
export const USERNAME_MESSAGES = [
  'Usernames are',
  'Use only letters',
  'Start and end with',
  "Don't put two full stops",
  'That username',
  'You can change your username',
]

export const USERNAME_HELP = '3 to 20 letters, numbers, full stops or underscores. This is the name everyone sees.'

export function usernameProblem(raw) {
  const v = (raw || '').trim().toLowerCase()
  if (!v) return 'Choose a username.'
  if (v.length < 3 || v.length > 20) return 'Usernames are 3 to 20 characters.'
  if (!/^[a-z0-9._]+$/.test(v)) return 'Use only letters, numbers, full stops (.) and underscores (_), with no spaces.'
  if (!/^[a-z0-9]/.test(v) || !/[a-z0-9]$/.test(v)) return 'Start and end with a letter or number.'
  if (v.includes('..')) return "Don't put two full stops in a row."
  return ''
}

// Checks a username as it's typed: { state: 'idle' | 'checking' | 'ok' | 'bad', message }.
// `current` is the person's own username, which is always fine to keep.
export function useUsernameCheck(value, current = null) {
  const [result, setResult] = useState({ state: 'idle', message: '' })
  useEffect(() => {
    const v = (value || '').trim().toLowerCase()
    if (!v || (current && v === current)) {
      setResult({ state: 'idle', message: '' })
      return
    }
    const local = usernameProblem(v)
    if (local) {
      setResult({ state: 'bad', message: local })
      return
    }
    setResult({ state: 'checking', message: '' })
    let live = true
    const timer = setTimeout(async () => {
      const { data, error } = await supabase.rpc('username_check', { p_name: v })
      if (!live) return
      if (error || !data) setResult({ state: 'idle', message: '' })
      else setResult(data.ok ? { state: 'ok', message: `${v} is available.` } : { state: 'bad', message: data.message })
    }, 350)
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [value, current])
  return result
}
