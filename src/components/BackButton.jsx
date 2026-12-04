import { useLocation, useNavigate } from 'react-router-dom'
import { BackIcon } from './Icons.jsx'

// Goes back a page, or home if this page was opened directly from a link.
export default function BackButton() {
  const navigate = useNavigate()
  const location = useLocation()
  const canGoBack = location.key !== 'default'
  return (
    <button type="button" className="btn-text" style={{ alignSelf: 'flex-start', padding: 0 }} onClick={() => (canGoBack ? navigate(-1) : navigate('/'))}>
      <BackIcon />
      Back
    </button>
  )
}
