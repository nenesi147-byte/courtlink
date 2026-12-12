import BackButton from '../components/BackButton.jsx'
import Credit from '../components/Credit.jsx'
import { useTitle } from '../lib/useTitle.js'

export default function Rules() {
  useTitle('Community rules')
  return (
    <div className="page page-narrow">
      <BackButton />
      <h1 className="page-title">Community rules</h1>
      <div className="card" style={{ gap: 8 }}>
        <ul className="rules">
          <li>CourtLink is for players aged 13 and over. Players under 18 need a parent or guardian's approval.</li>
          <li>Be respectful. No harassment, threats, hate or offensive content.</li>
          <li>Your profile photo should be a picture of you. Don't use someone else's photo.</li>
          <li>Only send photos anyone could see. No nude or sexual images, no violence, and no photos of other people without their permission.</li>
          <li>Meet at courts, never at private homes. CourtLink never shows anyone's home location.</li>
          <li>Don't ask young players for phone numbers, social media or to talk outside CourtLink.</li>
          <li>Don't pay strangers in advance. CourtLink doesn't handle payments.</li>
          <li>Show up when you've been accepted, or cancel so someone else can play.</li>
          <li>Rate courts honestly, from your own visit. Review the court, not the people who play there.</li>
          <li>Breaking these rules can get your account suspended or removed.</li>
        </ul>
      </div>
      <Credit />
    </div>
  )
}
