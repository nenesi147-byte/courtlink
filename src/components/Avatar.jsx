import { useEffect, useState } from 'react'
import { initialsOf, useAvatarUrl } from '../lib/avatars.js'

// A player's round picture: their profile photo, or the first letters of their name when there is no
// photo, it can't be loaded, or it isn't yours to see.
//
// `photo` is the photo's path when the list already carries it (null for "none"). Leave it out and the
// photo is looked up from `id`. `teen` says the photo sits in the private folder for under 18s.
// The picture is decoration next to the player's name, so screen readers skip it.
export default function Avatar({ id, name, photo, teen = false, size, className = '' }) {
  const url = useAvatarUrl({ id, given: photo, teen })
  const [broken, setBroken] = useState(false)
  useEffect(() => setBroken(false), [url])
  const classes = ['avatar', size ? `avatar-${size}` : '', className].filter(Boolean).join(' ')
  return (
    <span className={classes} aria-hidden="true">
      {url && !broken ? <img src={url} alt="" loading="lazy" decoding="async" draggable={false} onError={() => setBroken(true)} /> : initialsOf(name)}
    </span>
  )
}
