import { OPERATOR_NAME } from '../lib/site.js'

const FIRST_YEAR = 2026

// Who made CourtLink and owns it. Shown at the foot of the pages people go to for "about" details.
export default function Credit() {
  const now = new Date().getFullYear()
  const years = now > FIRST_YEAR ? `${FIRST_YEAR} to ${now}` : `${FIRST_YEAR}`
  return (
    <p className="credit">
      CourtLink by {OPERATOR_NAME}. © {years} {OPERATOR_NAME}. All rights reserved.
    </p>
  )
}
