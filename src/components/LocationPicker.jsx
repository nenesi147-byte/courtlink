import { useEffect, useRef } from 'react'
import { Map, Marker, NavigationControl, setWorkerUrl } from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import 'maplibre-gl/dist/maplibre-gl.css'
import { useTheme } from '../lib/theme.jsx'
import { MAP_STYLES } from '../lib/mapStyles.js'
import MapStatus, { useMapLoad } from './MapStatus.jsx'

setWorkerUrl(workerUrl)

// A map for choosing a court's spot: tap to drop the pin, drag it to fine-tune.
// `value` is [lng, lat] or null. Other courts show as small grey dots so duplicates are easy to spot.
export default function LocationPicker({ center, zoom, value, onChange, otherCourts = [] }) {
  const box = useRef(null)
  const mapRef = useRef(null)
  const pinRef = useRef(null)
  const dotsRef = useRef([])
  const onChangeRef = useRef(onChange)
  onChangeRef.current = onChange
  const { theme } = useTheme()

  useEffect(() => {
    const map = new Map({
      container: box.current,
      style: MAP_STYLES[theme] || MAP_STYLES.light,
      center: value || center,
      zoom: value ? 16 : zoom,
      attributionControl: { compact: true },
      // This map sits in the middle of a form: a swipe over it scrolls the form, two fingers move the map.
      cooperativeGestures: true,
    })
    map.addControl(new NavigationControl({ showCompass: false }), 'top-right')
    map.on('click', (e) => onChangeRef.current([e.lngLat.lng, e.lngLat.lat]))
    map.getCanvas().style.cursor = 'crosshair'
    mapRef.current = map
    return () => {
      map.remove()
      mapRef.current = null
      pinRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const [status, retry] = useMapLoad(mapRef, box, MAP_STYLES[theme] || MAP_STYLES.light)

  const shownTheme = useRef(theme)
  useEffect(() => {
    if (shownTheme.current === theme) return
    shownTheme.current = theme
    mapRef.current?.setStyle(MAP_STYLES[theme] || MAP_STYLES.light, { diff: false })
  }, [theme])

  // A new city moves the map there when no spot has been picked yet.
  const centerKey = center.join(',')
  useEffect(() => {
    if (!value) mapRef.current?.jumpTo({ center, zoom })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [centerKey])

  // Keep the pin where the chosen spot is, whether it came from a tap, a drag or a pasted link.
  const valueKey = value ? value.join(',') : ''
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    if (!value) {
      pinRef.current?.remove()
      pinRef.current = null
      return
    }
    if (!pinRef.current) {
      const pin = new Marker({ color: '#ee6730', draggable: true }).setLngLat(value).addTo(map)
      pin.getElement().setAttribute('aria-label', 'Court pin. Drag to move it.')
      // A finger on the pin is moving the pin, so the map's "use two fingers" reminder would be wrong then.
      const box = map.getContainer()
      let release
      const hold = () => {
        clearTimeout(release)
        box.classList.add('pin-held')
      }
      const letGo = () => {
        release = setTimeout(() => box.classList.remove('pin-held'), 400)
      }
      pin.getElement().addEventListener('touchstart', hold, { passive: true })
      pin.getElement().addEventListener('touchend', letGo)
      pin.getElement().addEventListener('touchcancel', letGo)
      pin.on('dragend', () => {
        const p = pin.getLngLat()
        onChangeRef.current([p.lng, p.lat])
      })
      pinRef.current = pin
    } else {
      pinRef.current.setLngLat(value)
    }
    const view = map.getCenter()
    const far = Math.abs(view.lng - value[0]) > 0.01 || Math.abs(view.lat - value[1]) > 0.01
    if (far || map.getZoom() < 14) map.easeTo({ center: value, zoom: Math.max(map.getZoom(), 16), duration: 400 })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [valueKey])

  // Courts that are already listed, as small dots.
  const othersKey = otherCourts.map((c) => c.id).join(',')
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    dotsRef.current.forEach((m) => m.remove())
    dotsRef.current = otherCourts.map((court) => {
      const el = document.createElement('span')
      el.className = 'picker-dot'
      el.title = court.name
      return new Marker({ element: el }).setLngLat(court.coords).addTo(map)
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [othersKey])

  return (
    <>
      <div ref={box} className="map-canvas" />
      <MapStatus state={status} onRetry={retry} />
    </>
  )
}
