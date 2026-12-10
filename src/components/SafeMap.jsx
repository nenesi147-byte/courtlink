import { useMediaQuery } from '../lib/useMediaQuery.js'
import { Component, Suspense, lazy } from 'react'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import MapStatus from './MapStatus.jsx'

// The map code is large, so it loads only when a page shows the map.
const loadCourtMap = () => import('./CourtMap.jsx')
const CourtMap = lazy(loadCourtMap)

// The map's helper file is fetched alongside the map code instead of after it.
let workerAsked = false
function askForWorker() {
  if (workerAsked || typeof document === 'undefined') return
  workerAsked = true
  const link = document.createElement('link')
  link.rel = 'prefetch'
  link.href = workerUrl
  document.head.appendChild(link)
}

// On a fast connection that isn't saving data, fetch the map code while the browser is idle,
// so the Map tab opens quickly. Slow or data-saving connections wait until a map is opened.
export function prefetchMapWhenIdle() {
  const connection = navigator.connection
  if (connection && (connection.saveData || /(^|-)2g$/.test(connection.effectiveType || ''))) return
  const run = () => {
    askForWorker()
    loadCourtMap().catch(() => {})
  }
  if ('requestIdleCallback' in window) window.requestIdleCallback(run, { timeout: 8000 })
  else setTimeout(run, 4000)
}

// Shown when a device or browser can't draw the map. The rest of the page keeps working.
function MapFallback({ error, hint }) {
  const message = String(error?.message || error || '')
  const detail = /webgl/i.test(message)
    ? "This browser can't draw maps because WebGL2 is turned off or not supported."
    : message.slice(0, 140)
  return (
    <div className="map-fallback" role="status">
      <p className="map-fallback-title">The map couldn't load on this device.</p>
      <p>{hint}</p>
      {detail ? <p className="map-fallback-detail">{detail}</p> : null}
    </div>
  )
}

// Catches a map crash so it can't blank the whole page.
class MapErrorBoundary extends Component {
  state = { error: null }

  static getDerivedStateFromError(error) {
    return { error }
  }

  componentDidCatch(error) {
    console.error('[CourtLink] map failed to load', error)
  }

  render() {
    if (this.state.error) return <MapFallback error={this.state.error} hint={this.props.hint} />
    return this.props.children
  }
}

// Wraps any map so a crash shows a short note instead of a blank page.
export function MapBoundary({ hint = 'Courts and games are still listed on Explore.', children }) {
  return (
    <MapErrorBoundary hint={hint}>
      <Suspense fallback={<MapStatus state="loading" />}>
        <AskForWorker />
        {children}
      </Suspense>
    </MapErrorBoundary>
  )
}

function AskForWorker() {
  askForWorker()
  return null
}

// One line under (or beside) a map that sits in a scrolling page, saying how to move it.
export function MapHint() {
  const touch = useMediaQuery('(pointer: coarse)')
  return (
    <p className="field-help map-hint">
      {touch
        ? 'Use two fingers to move the map. One finger scrolls the page.'
        : 'Drag to move the map. To zoom, hold Ctrl (⌘ on a Mac) and scroll, or use the + and − buttons.'}
    </p>
  )
}

export default function SafeMap(props) {
  return (
    <MapBoundary>
      <CourtMap {...props} />
    </MapBoundary>
  )
}
