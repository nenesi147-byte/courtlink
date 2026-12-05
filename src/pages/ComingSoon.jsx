import { useTitle } from '../lib/useTitle.js'

// A placeholder for parts of CourtLink that later milestones add.
export default function ComingSoon({ title, milestone, items }) {
  useTitle(title)
  return (
    <div className="page">
      <h1 className="page-title">{title}</h1>
      <div className="card" style={{ gap: 10 }}>
        <span className="pill pill-warm" style={{ alignSelf: 'flex-start' }}>
          Coming in milestone {milestone}
        </span>
        <ul style={{ margin: 0, paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 6, color: 'var(--tx2)', fontSize: 15 }}>
          {items.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </div>
    </div>
  )
}
