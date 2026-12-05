// Names and map view for a search place: { country, region, city }.
export function placeView(data, place) {
  const country = data.countryByCode(place.country)
  const region = place.region ? data.regionById(place.region) : null
  const city = place.city ? data.cityById(place.city) : null
  const name = city?.name || region?.name || country?.name || ''
  // "all of Nigeria", "all of Lagos" or "Houston"
  const whole = city ? city.name : region ? `all of ${region.name}` : country ? `all of ${country.name}` : ''
  let map
  if (city) map = { center: city.center, zoom: city.zoom }
  else if (region) map = { center: region.center, zoom: 7, bounds: region.bbox }
  else if (country) map = { center: country.center, zoom: 5, bounds: country.bbox }
  else map = { center: [7.49, 9.06], zoom: 5 }
  return { country, region, city, name, whole, map }
}

// Link to Add a court, starting in the place being searched.
export function addCourtLink(place) {
  const q = new URLSearchParams()
  if (place.country) q.set('country', place.country)
  if (place.region) q.set('region', place.region)
  if (place.city) q.set('city', place.city)
  return `/courts/new?${q}`
}
