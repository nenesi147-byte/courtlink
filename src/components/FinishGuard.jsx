import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../lib/auth.jsx'

// Pages someone signed in through Google can open before finishing sign up.
const OPEN_PAGES = ['/finish-signup', '/terms', '/privacy', '/rules', '/parent-approval']

// Sends people who signed in with Google but haven't finished signing up to the finish page.
export default function FinishGuard({ children }) {
  const auth = useAuth()
  const { pathname } = useLocation()
  if (auth.needsFinish && !OPEN_PAGES.includes(pathname)) return <Navigate to="/finish-signup" replace />
  return children
}
