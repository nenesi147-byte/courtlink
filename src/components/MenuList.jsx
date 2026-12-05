import { Link } from 'react-router-dom'
import { ChevronIcon } from './Icons.jsx'

// A short list of full-width bars, each leading to another page, like a phone's settings list.
// items: [{ to, label, icon, hint }], or { onClick, ... } for a bar that does something here instead.
export default function MenuList({ items, label }) {
  const shown = items.filter(Boolean)
  if (!shown.length) return null
  return (
    <nav className="card menu-list" aria-label={label}>
      {shown.map(({ to, onClick, label: text, icon: Icon, hint }) => {
        const inside = (
          <>
            {Icon && (
              <span className="menu-row-icon">
                <Icon />
              </span>
            )}
            <span className="menu-row-text">
              <span className="menu-row-label">{text}</span>
              {hint && <span className="menu-row-hint">{hint}</span>}
            </span>
            <ChevronIcon className="menu-row-chevron" />
          </>
        )
        return to ? (
          <Link key={to} to={to} className="menu-row">
            {inside}
          </Link>
        ) : (
          <button key={text} type="button" className="menu-row" onClick={onClick}>
            {inside}
          </button>
        )
      })}
    </nav>
  )
}
