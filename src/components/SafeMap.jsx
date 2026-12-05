import { Component, Suspense, lazy } from 'react'

// The map code is large, so it loads only when a page shows the map.
const CourtMap = lazy(() => import('./CourtMap.jsx'))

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
      <Suspense fallback={null}>{children}</Suspense>
    </MapErrorBoundary>
  )
}

export default function SafeMap(props) {
  return (
    <MapBoundary>
      <CourtMap {...props} />
    </MapBoundary>
  )
}
