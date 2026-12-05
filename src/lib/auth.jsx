import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { supabase } from './supabase.js'

// Who is signed in, and their profile. The database enforces every rule;
// this file only keeps the website in step with it.

const AuthContext = createContext(null)

const PROFILE_FIELDS = 'id, display_name, positions, skill, play_style, years_playing, bio, account_type, account_status, created_at'

// Turns Supabase's technical messages into plain ones.
export function friendlyAuthError(error) {
  const text = String(error?.message || error || '')
  if (/invalid login credentials/i.test(text)) return 'That email or password is wrong.'
  if (/already registered|already been registered|already exists/i.test(text)) return 'An account with that email already exists. Try logging in.'
  if (/password should be at least|weak password/i.test(text)) return 'Choose a longer password: at least 8 characters.'
  if (/email address not authorized|over_email_send_rate_limit|rate limit/i.test(text)) return "CourtLink can't send sign up emails right now. Try again later."
  if (/database error saving new user/i.test(text)) return "We couldn't create the account. Check your date of birth and the other details, then try again."
  if (/invalid email|unable to validate email|email address .* is invalid/i.test(text)) return 'Enter a valid email address.'
  if (/failed to fetch|network/i.test(text)) return "We couldn't reach CourtLink. Check your connection and try again."
  return text || 'Something went wrong. Try again.'
}

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  const [ready, setReady] = useState(false)
  const [profile, setProfile] = useState(null)
  const [privateProfile, setPrivateProfile] = useState(null)
  // Which account the loaded profile belongs to, so pages never act on a half loaded state.
  const [loadedFor, setLoadedFor] = useState(null)

  useEffect(() => {
    let active = true
    supabase.auth.getSession().then(({ data }) => {
      if (!active) return
      setSession(data.session)
      setReady(true)
    })
    const { data } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next)
      setReady(true)
    })
    return () => {
      active = false
      data.subscription.unsubscribe()
    }
  }, [])

  const userId = session?.user?.id ?? null

  const loadProfile = useCallback(async () => {
    if (!userId) {
      setProfile(null)
      setPrivateProfile(null)
      setLoadedFor(null)
      return
    }
    const [pub, priv] = await Promise.all([
      supabase.from('profiles').select(PROFILE_FIELDS).eq('id', userId).maybeSingle(),
      supabase.from('private_profiles').select('date_of_birth, home_city, home_area, parent_contact').eq('id', userId).maybeSingle(),
    ])
    setProfile(pub.data ?? null)
    setPrivateProfile(priv.data ?? null)
    setLoadedFor(userId)
  }, [userId])

  useEffect(() => {
    loadProfile()
  }, [loadProfile])

  const value = useMemo(
    () => ({
      ready,
      session,
      user: session?.user ?? null,
      profile,
      privateProfile,
      profileLoading: Boolean(userId) && loadedFor !== userId,
      reloadProfile: loadProfile,
      isTeen: profile?.account_type === 'teen',
      isLocked: profile?.account_status === 'pending_parent' || profile?.account_status === 'suspended',

      async signUp({ email, password, displayName, dateOfBirth, parentContact, homeCity, homeArea }) {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: {
              display_name: displayName,
              date_of_birth: dateOfBirth,
              parent_contact: parentContact || '',
              home_city: homeCity || '',
              home_area: homeArea || '',
              terms_accepted: 'true',
            },
          },
        })
        if (error) throw error
        return data
      },

      async signIn(email, password) {
        const { error } = await supabase.auth.signInWithPassword({ email, password })
        if (error) throw error
      },

      async signOut() {
        await supabase.auth.signOut()
      },

      async saveProfile(changes) {
        const { error } = await supabase.from('profiles').update(changes).eq('id', userId)
        if (error) throw error
      },

      async savePrivate(changes) {
        const { error } = await supabase.from('private_profiles').update(changes).eq('id', userId)
        if (error) throw error
      },
    }),
    [ready, session, profile, privateProfile, loadedFor, loadProfile, userId]
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  return useContext(AuthContext)
}
