import { Field } from './Form.jsx'
import { USERNAME_HELP, useUsernameCheck } from '../lib/username.js'

// A username box that says whether the name is free as you type. Letters are kept lower case.
export default function UsernameField({ value, onChange, error, current = null, help = USERNAME_HELP, label = 'Username', note }) {
  const check = useUsernameCheck(value, current)
  const shownError = error || (check.state === 'bad' ? check.message : '')
  return (
    <Field label={label} help={help} error={shownError}>
      {(p) => (
        <>
          <input
            {...p}
            autoComplete="username"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            maxLength={20}
            value={value}
            onChange={(e) => onChange(e.target.value.toLowerCase())}
          />
          {!shownError && check.state === 'checking' && (
            <span className="field-help" role="status">
              Checking…
            </span>
          )}
          {!shownError && check.state === 'ok' && (
            <span className="field-ok" role="status">
              {check.message}
            </span>
          )}
          {note}
        </>
      )}
    </Field>
  )
}

// Use before saving: a problem with the typed name, or '' when it can be sent.
export { usernameProblem } from '../lib/username.js'
