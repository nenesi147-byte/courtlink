import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { openedFromRecoveryLink, supabase } from './supabase.js'
import { TERMS_VERSION } from './site.js'
import { forgetPhotos } from './avatars.js'

// Who is signed in, and their profile. The database enforces every rule;
// this file only keeps the website in step with it.

const AuthContext = createContext(null)

// Things to tidy up on this device before signing out, like turning off its notifications.
const signOutTasks = new Set()
export function onBeforeSignOut(task) {
  signOutTasks.add(task)
  return () => signOutTasks.delete(task)
}
// Checks the current password again before a sensitive change, so a phone left
// logged in can't be used to take over or delete the account.
async function confirmPassword(email, password) {
  const { error } = await supabase.auth.signInWithPassword({ email, password })
  if (error) throw new Error(/invalid login credentials/i.test(error.message) ? 'Your current password is wrong.' : friendlyAuthError(error))
}

async function beforeSignOut() {
  for (const task of signOutTasks) {
    try {
      await task()
    } catch {
      // Signing out must still work.
    }
  }
}

const PROFILE_FIELDS = 'id, display_name, username, name_changed_at, positions, skill, play_style, years_playing, bio, account_type, account_status, created_at, home_court_id, home_court_name, photo_path'

// Turns Supabase's technical messages into plain ones.
export function friendlyAuthError(error) {
  const text = String(error?.message || error || '')
  if (/invalid login credentials/i.test(text)) return 'That email or password is wrong.'
  if (/email not confirmed|email_not_confirmed/i.test(text)) return 'Confirm your email first. Open the link in the email CourtLink sent you.'
  if (/should be different|same_password/i.test(text)) return 'Your new password must be different from your current one.'
  if (/already registered|already been registered|already exists/i.test(text)) return 'An account with that email already exists. Try logging in.'
  if (/password should be at least|weak password/i.test(text)) return 'Choose a longer password: at least 8 characters.'
  if (/email address not authorized|over_email_send_rate_limit|rate limit/i.test(text)) return "CourtLink can't send emails right now. Wait a few minutes and try again."
  if (/only request this after|security purposes/i.test(text)) return 'An email was just sent. Wait a minute before asking for another.'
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
  const [isAdmin, setIsAdmin] = useState(false)
  // Which account the loaded profile belongs to, so pages never act on a half loaded state.
  const [loadedFor, setLoadedFor] = useState(null)
  // True when this visit came from a password reset link, so a new password can be set without the old one.
  const [recovering, setRecovering] = useState(openedFromRecoveryLink)

  useEffect(() => {
    let active = true
    supabase.auth.getSession().then(({ data }) => {
      if (!active) return
      setSession(data.session)
      setReady(true)
    })
    const { data } = supabase.auth.onAuthStateChange((event, next) => {
      if (event === 'PASSWORD_RECOVERY') setRecovering(true)
      if (event === 'SIGNED_OUT') {
        setRecovering(false)
        // Links to private (teen) photos belong to whoever was signed in.
        forgetPhotos()
      }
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
      setIsAdmin(false)
      setLoadedFor(null)
      return
    }
    const [pub, priv, admin] = await Promise.all([
      supabase.from('profiles').select(PROFILE_FIELDS).eq('id', userId).maybeSingle(),
      supabase.from('private_profiles').select('date_of_birth, home_region, home_city, home_area, parent_contact, terms_version, hide_strong_language, keyboard_shortcuts').eq('id', userId).maybeSingle(),
      supabase.rpc('is_admin'),
    ])
    setProfile(pub.data ?? null)
    setPrivateProfile(priv.data ?? null)
    setIsAdmin(admin.data === true)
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
      isAdmin,
      isLocked: profile?.account_status === 'pending_parent' || profile?.account_status === 'suspended',

      async signUp({ email, password, displayName, dateOfBirth, parentContact, homeRegion, homeCity, homeArea }) {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            // The confirmation link brings people back to finish their profile.
            emailRedirectTo: `${window.location.origin}/profile/edit?welcome=1`,
            data: {
              display_name: displayName,
              date_of_birth: dateOfBirth,
              parent_contact: parentContact || '',
              home_region: homeRegion || '',
              home_city: homeCity || '',
              home_area: homeArea || '',
              terms_accepted: 'true',
              terms_version: TERMS_VERSION,
            },
          },
        })
        if (error) throw error
        return data
      },

      // Google sign-in. New Google accounts come back without a profile and finish signing up first.
      async signInWithGoogle() {
        const { error } = await supabase.auth.signInWithOAuth({
          provider: 'google',
          options: { redirectTo: `${window.location.origin}/finish-signup` },
        })
        if (error) throw new Error("Google sign-in isn't available right now. Use your email instead.")
      },

      // Signed in (through Google) but hasn't finished signing up yet.
      needsFinish: Boolean(userId) && loadedFor === userId && !profile,

      async completeSignup({ displayName, dateOfBirth, parentContact, homeRegion, homeCity, homeArea }) {
        const { error } = await supabase.rpc('complete_signup', {
          p_display_name: displayName,
          p_date_of_birth: dateOfBirth,
          p_home_region: homeRegion || null,
          p_home_city: homeCity || null,
          p_home_area: homeArea || null,
          p_parent_contact: parentContact || null,
          p_terms_accepted: true,
          p_terms_version: TERMS_VERSION,
        })
        if (error) throw new Error(friendlyAuthError(error))
        await loadProfile(userId)
      },

      async signIn(email, password) {
        const { error } = await supabase.auth.signInWithPassword({ email, password })
        if (error) throw error
      },

      async signOut() {
        await beforeSignOut()
        await supabase.auth.signOut()
      },

      recovering,

      // Emails a link for setting a new password. Says nothing about whether the email has an account.
      async sendPasswordReset(email) {
        const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/reset-password` })
        if (error) throw new Error(friendlyAuthError(error))
      },

      async resendConfirmation(email) {
        const { error } = await supabase.auth.resend({
          type: 'signup',
          email,
          options: { emailRedirectTo: `${window.location.origin}/profile/edit?welcome=1` },
        })
        if (error) throw new Error(friendlyAuthError(error))
      },

      // Only after opening a reset link: sets a new password without asking for the old one.
      async setNewPassword(next) {
        const { error } = await supabase.auth.updateUser({ password: next })
        if (error) throw new Error(friendlyAuthError(error))
        setRecovering(false)
      },

      async changePassword(current, next) {
        await confirmPassword(session?.user?.email, current)
        const { error } = await supabase.auth.updateUser({ password: next })
        if (error) throw new Error(friendlyAuthError(error))
      },

      async deleteAccount(password) {
        await confirmPassword(session?.user?.email, password)
        await beforeSignOut()
        const { error } = await supabase.rpc('delete_my_account')
        if (error) throw new Error("Your account wasn't deleted. Try again.")
        await supabase.auth.signOut({ scope: 'local' })
      },

      async saveProfile(changes) {
        const { error } = await supabase.from('profiles').update(changes).eq('id', userId)
        if (error) throw error
      },

      // Agrees to the current terms after they change.
      async acceptTerms() {
        const { error } = await supabase.rpc('accept_terms', { p_version: TERMS_VERSION })
        if (error) throw new Error("That didn't save. Try again.")
        await loadProfile()
      },

      async savePrivate(changes) {
        const { error } = await supabase.from('private_profiles').update(changes).eq('id', userId)
        if (error) throw error
      },
    }),
    [ready, session, profile, privateProfile, isAdmin, loadedFor, loadProfile, userId, recovering]
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  return useContext(AuthContext)
}
