// Words and links for sharing a game. Dates are written out in full ("Sat 6 Dec") because
// "Tomorrow" would be wrong by the time a friend reads the message.

export function fullWhen(date, timeZone) {
  const day = date.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone })
  const time = date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone })
  return `${day}, ${time}`
}

export function gameLink(gameId, origin = window.location.origin) {
  return `${origin}/games/${gameId}`
}

export function shareText(game, court, city) {
  const spots = game.open > 0 ? `${game.open} ${game.open === 1 ? 'spot' : 'spots'} open` : 'Full, but you can still see it'
  return `${game.format} basketball (${game.skill}), ${fullWhen(game.startsAt, game.timezone)} at ${court.name}, ${court.area}, ${city.name}. ${game.cost}. ${spots}. Ask to join on CourtLink:`
}

// The game a message's words link to, as "g_..." (the database checks it exists).
export function linkedGameId(text) {
  const m = /\/games\/(g_[A-Za-z0-9]{2,40})/.exec(text || '')
  return m ? m[1] : null
}
