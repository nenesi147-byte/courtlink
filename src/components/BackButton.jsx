import { useLocation, useNavigate } from 'react-router-dom'
import { BackIcon } from './Icons.jsx'

// Goes back a page, or home if this page was opened directly from a link.
// On a computer the Esc key presses it (see lib/shortcuts.jsx). Forms pass `esc={false}`, so a stray
// Esc can't throw away what's been filled in.
export default function BackButton({ esc = true }) {
  const navigate = useNavigate()
  const location = useLocation()
  const canGoBack = location.key !== 'default'
  return (
    <button type="button" className="btn-text" data-back={esc ? '' : undefined} style={{ alignSelf: 'flex-start', padding: 0 }} onClick={() => (canGoBack ? navigate(-1) : navigate('/'))}>
      <BackIcon />
      Back
    </button>
  )
}
