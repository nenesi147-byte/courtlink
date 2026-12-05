import { useEffect, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import { LngLatBounds, Map, Marker, NavigationControl, setWorkerUrl } from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import 'maplibre-gl/dist/maplibre-gl.css'
import { useTheme } from '../lib/theme.jsx'

setWorkerUrl(workerUrl)

// Free map tiles from OpenFreeMap: no account, no key and no cookies.
const STYLES = {
  light: 'https://tiles.openfreemap.org/styles/positron',
  dark: 'https://tiles.openfreemap.org/styles/dark',
}

// Sample cities are made up, so the real place names under them are hidden.
// Real cities show street and area names.
function setPlaceNames(map, show) {
  for (const layer of map.getStyle()?.layers || []) {
    if (layer.type === 'symbol') map.setLayoutProperty(layer.id, 'visibility', show ? 'visible' : 'none')
  }
}

function PinGraphic() {
  return (
    <svg width="34" height="44" viewBox="0 0 34 44" aria-hidden="true">
      <path d="M17 42 C17 42 2.5 26 2.5 16 A14.5 14.5 0 0 1 31.5 16 C31.5 26 17 42 17 42 Z" stroke="#111111" strokeWidth="2.5" />
      <circle cx="17" cy="16" r="6" />
    </svg>
  )
}

// Shows courts as pins and frames them all. `faded(court)` dims courts outside the chosen areas.
export default function CourtMap({ courts, center, zoom, hidePlaceNames = false, selectedId, onSelect, faded }) {
  const box = useRef(null)
  const mapRef = useRef(null)
  const markersRef = useRef([])
  const { theme } = useTheme()
  const hideNamesRef = useRef(hidePlaceNames)
  hideNamesRef.current = hidePlaceNames

  // Create the map once.
  useEffect(() => {
    const map = new Map({
      container: box.current,
      style: STYLES[theme] || STYLES.light,
      center,
      zoom,
      attributionControl: { compact: true },
    })
    map.addControl(new NavigationControl({ showCompass: false }), 'top-right')
    map.on('style.load', () => setPlaceNames(map, !hideNamesRef.current))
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
    // diff: false reloads the style fully, so place names are set again on style.load.
    mapRef.current?.setStyle(STYLES[theme] || STYLES.light, { diff: false })
  }, [theme])

  // Show or hide place names when switching between a real city and a sample city.
  useEffect(() => {
    const map = mapRef.current
    if (map?.isStyleLoaded()) setPlaceNames(map, !hidePlaceNames)
  }, [hidePlaceNames])

  // Frame all the city's courts whenever the city changes. A city with no courts opens on its center.
  const cityKey = courts.map((c) => c.id).join(',') + '@' + center.join(',')
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    if (courts.length === 0) {
      map.jumpTo({ center, zoom })
      return
    }
    const bounds = new LngLatBounds()
    courts.forEach((c) => bounds.extend(c.coords))
    map.fitBounds(bounds, { padding: { top: 70, bottom: 70, left: 50, right: 50 }, maxZoom: 14, duration: 500 })
  }, [cityKey]) // eslint-disable-line react-hooks/exhaustive-deps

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
      el.setAttribute('aria-label', `${court.name}, ${court.area}`)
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

  return <div ref={box} className="map-canvas" />
}
