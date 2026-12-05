import { useCallback, useEffect, useState } from 'react'

const SLOW_AFTER = 8000

// Follows a map until it has drawn once, and keeps it sized to its box when the page around it changes.
// Call it after the effect that creates the map. Returns the state and a retry that asks for the map style again.
export function useMapLoad(mapRef, boxRef, style) {
  const [state, setState] = useState('loading') // loading, slow, failed, ready
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const map = mapRef.current
    const box = boxRef.current
    if (!map || !box) return
    let done = false
    const ready = () => {
      done = true
      setState('ready')
    }
    // A failed style download leaves the map blank; tile hiccups after that are retried by the map itself.
    const onError = () => {
      if (!done && !map.isStyleLoaded()) setState('failed')
    }
    if (attempt === 0 && map.loaded()) ready()
    else map.once(attempt === 0 ? 'load' : 'idle', ready)
    map.on('error', onError)
    const slow = setTimeout(() => !done && setState((s) => (s === 'loading' ? 'slow' : s)), SLOW_AFTER)
    const resize = typeof ResizeObserver === 'function' ? new ResizeObserver(() => map.resize()) : null
    resize?.observe(box)
    return () => {
      clearTimeout(slow)
      resize?.disconnect()
      map.off('load', ready)
      map.off('idle', ready)
      map.off('error', onError)
    }
  }, [attempt]) // eslint-disable-line react-hooks/exhaustive-deps

  const retry = useCallback(() => {
    const map = mapRef.current
    if (!map) return
    setState('loading')
    map.setStyle(style, { diff: false })
    setAttempt((n) => n + 1)
  }, [mapRef, style])

  return [state, retry]
}

// What shows over the map box until the map has drawn. Also used while the map code itself downloads.
export default function MapStatus({ state, onRetry }) {
  if (state === 'ready') return null
  const waiting = state === 'loading' || state === 'slow'
  return (
    <div className={waiting ? 'map-status map-status-waiting' : 'map-status'} role="status">
      {waiting && <span className="map-status-dot" aria-hidden="true" />}
      <p className="map-status-title">{state === 'failed' ? "The map couldn't load." : 'Loading map…'}</p>
      {state === 'slow' && <p>This can take a moment on mobile data.</p>}
      {state === 'failed' && <p>Check your connection, then try again.</p>}
      {(state === 'slow' || state === 'failed') && onRetry && (
        <button type="button" className="btn btn-secondary btn-small" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  )
}
