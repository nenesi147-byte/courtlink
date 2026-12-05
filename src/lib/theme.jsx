import { createContext, useContext, useEffect, useState } from 'react'
import { onStorageChoice, rememberItem } from './storage.js'

// "system" follows the phone or computer's own light or dark setting, and changes when it does.
// `theme` is what's shown (light or dark); `choice` is what the person picked.
const ThemeContext = createContext({ theme: 'light', choice: 'system', setChoice: () => {} })
const KEY = 'courtlink-theme'
const CHOICES = ['system', 'light', 'dark']

const darkQuery = () => (typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null)

function savedChoice() {
  try {
    const saved = localStorage.getItem(KEY)
    return CHOICES.includes(saved) ? saved : 'system'
  } catch {
    return 'system'
  }
}

export function ThemeProvider({ children }) {
  const [choice, setChoice] = useState(savedChoice)
  const [systemDark, setSystemDark] = useState(() => Boolean(darkQuery()?.matches))
  const theme = choice === 'system' ? (systemDark ? 'dark' : 'light') : choice

  // Follow the device while "Match my phone" is picked.
  useEffect(() => {
    const query = darkQuery()
    if (!query) return
    const update = () => setSystemDark(query.matches)
    query.addEventListener?.('change', update)
    return () => query.removeEventListener?.('change', update)
  }, [])

  useEffect(() => {
    document.documentElement.dataset.theme = theme
  }, [theme])

  // Remembered only if the person allowed it in the storage notice.
  useEffect(() => {
    rememberItem(KEY, choice)
    return onStorageChoice(() => rememberItem(KEY, choice))
  }, [choice])

  return <ThemeContext.Provider value={{ theme, choice, setChoice }}>{children}</ThemeContext.Provider>
}

export function useTheme() {
  return useContext(ThemeContext)
}
