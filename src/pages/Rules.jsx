import BackButton from '../components/BackButton.jsx'
import { useTitle } from '../lib/useTitle.js'

export default function Rules() {
  useTitle('Community rules')
  return (
    <div className="page page-narrow">
      <BackButton />
      <h1 className="page-title">Community rules</h1>
      <p className="note-dashed">
        This is a demo. Before a real launch, CourtLink needs full terms of use and a privacy policy reviewed by a qualified expert.
      </p>
      <div className="card" style={{ gap: 8 }}>
        <ul className="rules">
          <li>CourtLink is for players aged 13 and over. Players under 18 need a parent or guardian's approval.</li>
          <li>Be respectful. No harassment, threats, hate or offensive content.</li>
          <li>Meet at courts, never at private homes. CourtLink never shows anyone's home location.</li>
          <li>Don't ask young players for phone numbers, social media or to talk outside CourtLink.</li>
          <li>Don't pay strangers in advance. CourtLink doesn't handle payments.</li>
          <li>Show up when you've been accepted, or cancel so someone else can play.</li>
          <li>Breaking these rules can get your account suspended or removed.</li>
        </ul>
      </div>
    </div>
  )
}
