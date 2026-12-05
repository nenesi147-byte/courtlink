import { createContext, useContext, useEffect, useState } from 'react'
import { onStorageChoice, rememberItem } from './storage.js'

const ThemeContext = createContext({ theme: 'light', setTheme: () => {} })
const KEY = 'courtlink-theme'

export function ThemeProvider({ children }) {
  const [theme, setTheme] = useState(() => document.documentElement.dataset.theme || 'light')

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    // Remembered only if the person allowed it in the storage notice.
    rememberItem(KEY, theme)
    return onStorageChoice(() => rememberItem(KEY, theme))
  }, [theme])

  return <ThemeContext.Provider value={{ theme, setTheme }}>{children}</ThemeContext.Provider>
}

export function useTheme() {
  return useContext(ThemeContext)
}
