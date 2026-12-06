import { useAuth } from './auth.jsx'
import { hideStrongWords } from './language.js'

const asIs = (text) => text

// What chats show: words as sent, or with strong language hidden if you turned that on in Settings.
export function useCleanText() {
  const auth = useAuth()
  return auth.privateProfile?.hide_strong_language ? hideStrongWords : asIs
}
