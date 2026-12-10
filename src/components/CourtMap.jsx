import { useEffect, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import { LngLatBounds, Map, Marker, NavigationControl, setWorkerUrl } from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import 'maplibre-gl/dist/maplibre-gl.css'
import { useTheme } from '../lib/theme.jsx'
import { MAP_STYLES as STYLES } from '../lib/mapStyles.js'
import MapStatus, { useMapLoad } from './MapStatus.jsx'

setWorkerUrl(workerUrl)

const FRAME_PADDING = { top: 70, bottom: 70, left: 50, right: 50 }

// Where the map was last looking, so coming back from a court (with Back) lands on the same view
// instead of zooming out to every court again. Kept for this visit only.
let lastCamera = null

function PinGraphic() {
  return (
    <svg width="34" height="44" viewBox="0 0 34 44" aria-hidden="true">
      <path d="M17 42 C17 42 2.5 26 2.5 16 A14.5 14.5 0 0 1 31.5 16 C31.5 26 17 42 17 42 Z" stroke="#111111" strokeWidth="2.5" />
      <circle cx="17" cy="16" r="6" />
    </svg>
  )
}

// Shows courts as pins and frames them all. Tapping a pin calls onSelect with the court's id.
// `faded(court)` dims courts outside the chosen areas. With no courts, the map shows `bounds`
// ([west, south, east, north]) if given, or `center` and `zoom`.
// `inPage` is for a map that sits in a page people scroll: a swipe or the mouse wheel over it scrolls
// the page, and moving the map takes two fingers (or Ctrl and the wheel). Without it the map would
// swallow every scroll that starts on it. A map with a panel to itself leaves it off.
export default function CourtMap({ courts, center, zoom, bounds = null, selectedId = null, onSelect, faded, inPage = false }) {
  const box = useRef(null)
  const mapRef = useRef(null)
  const markersRef = useRef([])
  const { theme } = useTheme()
  const placeKey = courts.map((c) => c.id).join(',') + '@' + center.join(',') + '@' + (bounds || []).join(',')
  const keyRef = useRef(placeKey)
  keyRef.current = placeKey

  // Create the map once, already framed on the place's courts (or where it was left, for the same
  // place). Starting wide and then zooming in would download the map twice, which is slow on mobile data.
  useEffect(() => {
    const start =
      lastCamera?.key === placeKey
        ? { center: lastCamera.center, zoom: lastCamera.zoom }
        : courts.length
          ? { bounds: courts.reduce((frame, c) => frame.extend(c.coords), new LngLatBounds()), fitBoundsOptions: { padding: FRAME_PADDING, maxZoom: 14 } }
          : bounds
            ? { bounds: [[bounds[0], bounds[1]], [bounds[2], bounds[3]]], fitBoundsOptions: { padding: 30, maxZoom: 12 } }
            : { center, zoom }
    const map = new Map({
      container: box.current,
      style: STYLES[theme] || STYLES.light,
      ...start,
      attributionControl: { compact: true },
      cooperativeGestures: inPage,
    })
    map.addControl(new NavigationControl({ showCompass: false }), 'top-right')
    map.on('moveend', () => {
      const c = map.getCenter()
      lastCamera = { key: keyRef.current, center: [c.lng, c.lat], zoom: map.getZoom() }
    })
    mapRef.current = map
    return () => {
      markersRef.current.forEach((m) => m.marker.remove())
      markersRef.current = []
      map.remove()
      mapRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Swap the map colors when the theme changes (not on the first draw).
  const shownTheme = useRef(theme)
  useEffect(() => {
    if (shownTheme.current === theme) return
    shownTheme.current = theme
    mapRef.current?.setStyle(STYLES[theme] || STYLES.light, { diff: false })
  }, [theme])

  const [status, retry] = useMapLoad(mapRef, box, STYLES[theme] || STYLES.light)

  // Frame all the place's courts whenever the place changes. A place with no courts shows its whole area.
  // The first framing happens when the map is made.
  const framedKey = useRef(placeKey)
  useEffect(() => {
    const map = mapRef.current
    if (!map || framedKey.current === placeKey) return
    framedKey.current = placeKey
    if (courts.length === 0) {
      if (bounds) {
        map.fitBounds([[bounds[0], bounds[1]], [bounds[2], bounds[3]]], { padding: 30, maxZoom: 12, duration: 0 })
      } else {
        map.jumpTo({ center, zoom })
      }
      return
    }
    const frame = new LngLatBounds()
    courts.forEach((c) => frame.extend(c.coords))
    map.fitBounds(frame, { padding: FRAME_PADDING, maxZoom: 14, duration: 500 })
  }, [placeKey]) // eslint-disable-line react-hooks/exhaustive-deps

  // Draw one pin per court.
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    markersRef.current.forEach((m) => {
      m.marker.remove()
      setTimeout(() => m.root.unmount(), 0)
    })
    markersRef.current = courts.map((court) => {
      const el = document.createElement('button')
      el.type = 'button'
      el.className = ['pin', court.id === selectedId ? 'selected' : '', faded && faded(court) ? 'faded' : ''].join(' ')
      el.setAttribute('aria-label', `Open ${court.name}, ${court.area}`)
      el.title = court.name
      el.addEventListener('click', (e) => {
        e.stopPropagation()
        onSelect(court.id)
      })
      const root = createRoot(el)
      root.render(<PinGraphic />)
      const marker = new Marker({ element: el, anchor: 'bottom' }).setLngLat(court.coords).addTo(map)
      return { marker, root }
    })
  }, [courts, selectedId, faded, onSelect])

  return (
    <>
      <div ref={box} className="map-canvas" />
      <MapStatus state={status} onRetry={retry} />
    </>
  )
}
