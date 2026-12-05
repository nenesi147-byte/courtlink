import { useEffect } from 'react'
import { useData } from '../lib/data.jsx'
import PlacePicker from './PlacePicker.jsx'
import { Field } from './Form.jsx'

// A private home place: country and state, then an optional city and neighbourhood.
// value: { country, region, city, area }. Everything is optional; "Clear" removes it.
export default function HomePlaceFields({ value, onChange, legend = 'Home area (optional, private)' }) {
  const data = useData()
  const city = value.city ? data.cityById(value.city) : null
  const preset = city?.areas || []
  const hasPlace = Boolean(value.region)
  const region = value.region ? data.regionById(value.region) : null

  // A saved home place only stores the state and city; fill in the country once the state's details load.
  useEffect(() => {
    if (region && region.country !== value.country) onChange({ ...value, country: region.country })
  }, [region, value, onChange])

  return (
    <fieldset className="field-group">
      <legend>{legend}</legend>
      <p className="field-help">Only you see this. CourtLink opens on this place when you search.</p>
      <div className="field">
        <span className="label">Country, state and city</span>
        <PlacePicker
          label="Home area"
          mode="form"
          value={value}
          onChange={(next) => onChange({ ...next, area: '' })}
        />
        {hasPlace && (
          <button type="button" className="btn-text" style={{ alignSelf: 'flex-start', padding: 0 }} onClick={() => onChange({ country: '', region: '', city: '', area: '' })}>
            Clear home area
          </button>
        )}
      </div>
      {hasPlace &&
        (preset.length ? (
          <Field label="Neighbourhood">
            {(p) => (
              <select {...p} value={value.area} onChange={(e) => onChange({ ...value, area: e.target.value })}>
                <option value="">Any area</option>
                {preset.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>
            )}
          </Field>
        ) : (
          <Field label="Neighbourhood (optional)">
            {(p) => <input {...p} maxLength={60} value={value.area} onChange={(e) => onChange({ ...value, area: e.target.value })} />}
          </Field>
        ))}
    </fieldset>
  )
}
