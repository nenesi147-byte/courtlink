import { useEffect } from 'react'

// Sets the browser tab title for the current page. Undefined leaves it to a page shown inside this one.
export function useTitle(title) {
  useEffect(() => {
    if (title === undefined) return
    document.title = title ? `${title} · CourtLink` : 'CourtLink'
  }, [title])
}
