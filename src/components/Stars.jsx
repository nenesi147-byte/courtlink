import { useRef } from 'react'

const STAR = 'M12 2.6l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.5l-5.9 3.1 1.2-6.5L2.5 9.5l6.6-.9L12 2.6z'
const FIVE = [1, 2, 3, 4, 5]
const WORDS = { 1: 'Poor', 2: 'Fair', 3: 'Good', 4: 'Very good', 5: 'Excellent' }

const Star = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d={STAR} />
  </svg>
)

// An average like 4.25 as "4.3". Whole numbers keep their ".0" so a column of them lines up.
export const formatRating = (average) => Number(average).toFixed(1)

export const ratingsWord = (count) => (count === 1 ? '1 rating' : `${count} ratings`)

// Five stars filled up to `value`, which can be a fraction (an average).
export function Stars({ value, size = 16, label }) {
  const filled = (Math.max(0, Math.min(5, Number(value) || 0)) / 5) * 100
  return (
    <span className="stars" role="img" aria-label={label ?? `${formatRating(value)} out of 5 stars`} style={{ '--star': `${size}px` }}>
      <span className="stars-row stars-empty" aria-hidden="true">
        {FIVE.map((n) => (
          <Star key={n} />
        ))}
      </span>
      <span className="stars-row stars-full" aria-hidden="true" style={{ width: `${filled}%` }}>
        {FIVE.map((n) => (
          <Star key={n} />
        ))}
      </span>
    </span>
  )
}

// A court's rating on one line: a star, the average and how many ratings. Nothing if it has none.
export function RatingLine({ rating }) {
  if (!rating?.count) return null
  return (
    <span className="rating-line">
      <span className="rating-line-star" aria-hidden="true">
        <Star />
      </span>
      <span aria-hidden="true">
        {formatRating(rating.average)} <span className="rating-line-count">({rating.count})</span>
      </span>
      <span className="visually-hidden">
        Rated {formatRating(rating.average)} out of 5, from {ratingsWord(rating.count)}
      </span>
    </span>
  )
}

// Picking 1 to 5 stars. Works by tap, and by arrow keys like a row of radio buttons.
export function StarInput({ value, onChange, label = 'Your rating' }) {
  const buttons = useRef([])

  function onKeyDown(e) {
    const step = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : 0
    if (!step) return
    e.preventDefault()
    const next = Math.max(1, Math.min(5, (value || 0) + step))
    onChange(next)
    buttons.current[next - 1]?.focus()
  }

  return (
    <div className="star-input">
      <div className="star-input-row" role="radiogroup" aria-label={label} onKeyDown={onKeyDown}>
        {FIVE.map((n) => (
          <button
            key={n}
            ref={(el) => {
              buttons.current[n - 1] = el
            }}
            type="button"
            role="radio"
            aria-checked={value === n}
            aria-label={n === 1 ? '1 star' : `${n} stars`}
            tabIndex={(value || 1) === n ? 0 : -1}
            className={n <= value ? 'star-btn on' : 'star-btn'}
            onClick={() => onChange(n)}
          >
            <Star />
          </button>
        ))}
      </div>
      <span className="star-input-word" aria-live="polite">
        {WORDS[value] || 'Tap a star'}
      </span>
    </div>
  )
}
