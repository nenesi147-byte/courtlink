import { dayLabel, gameStart, timeLabel, timeOfDay } from '../lib/dates.js'

// Sample data for the demo: two made up cities.
// Milestone 2 moves all of this into the Supabase database.
// Coordinates are [longitude, latitude]. The map hides real place names,
// so these made up cities can sit on any real street layout.

export const CITIES = [
  {
    id: 'harbor',
    name: 'Harbor City',
    currency: '₦',
    center: [3.4, 6.455],
    zoom: 12.4,
    areas: ['Northside', 'Old Market', 'Riverside', 'Eastgate'],
  },
  {
    id: 'pine',
    name: 'Pine Valley',
    currency: '$',
    center: [7.49, 9.06],
    zoom: 12.2,
    areas: ['Central', 'Hillview', 'Lakeside'],
  },
]

export const PEOPLE = {
  u1: { name: 'Marcus T.', initials: 'MT' },
  u3: { name: 'Kofi B.', initials: 'KB' },
  u4: { name: 'Lena M.', initials: 'LM' },
  u7: { name: 'Jordan K.', initials: 'JK' },
  u8: { name: 'Sam R.', initials: 'SR' },
  u5: { name: 'Northside Rec desk', initials: 'NR', manager: true },
  u6: { name: 'Valley Sports Hall desk', initials: 'VS', manager: true },
}

export const COURTS = [
  { id: 'k1', city: 'harbor', area: 'Riverside', name: 'Riverside Park Courts', type: 'Outdoor', cost: 'Free', size: 'Full court', surface: 'Concrete', hours: 'Open all day', facilities: ['Lights', 'Drinking water', 'Seating'], coords: [3.388, 6.447] },
  { id: 'k2', city: 'harbor', area: 'Northside', name: 'Northside Rec Center', type: 'Indoor', cost: '₦1,500 entry', size: 'Full court', surface: 'Wood', hours: '8 AM to 10 PM', facilities: ['Lights', 'Restrooms', 'Changing rooms', 'Parking'], manager: 'u5', coords: [3.402, 6.468] },
  { id: 'k3', city: 'harbor', area: 'Old Market', name: 'Old Market Cage', type: 'Outdoor', cost: 'Free', size: 'Half court', surface: 'Asphalt', hours: 'Open all day', facilities: ['Seating'], coords: [3.396, 6.456] },
  { id: 'k4', city: 'harbor', area: 'Riverside', name: 'Harbor Pier Court', type: 'Outdoor', cost: 'Free', size: 'Full court', surface: 'Sports tiles', hours: '6 AM to 11 PM', facilities: ['Lights', 'Seating'], coords: [3.381, 6.441] },
  { id: 'k5', city: 'harbor', area: 'Eastgate', name: 'Eastgate Community Gym', type: 'Indoor', cost: '₦1,000 entry', size: 'Full court', surface: 'Wood', hours: '9 AM to 9 PM', facilities: ['Lights', 'Restrooms', 'Drinking water'], coords: [3.415, 6.452] },
  { id: 'k6', city: 'pine', area: 'Lakeside', name: 'Lakeside Courts', type: 'Outdoor', cost: 'Free', size: 'Full court', surface: 'Concrete', hours: 'Open all day', facilities: ['Lights', 'Parking', 'Drinking water'], coords: [7.478, 9.052] },
  { id: 'k7', city: 'pine', area: 'Central', name: 'Valley Sports Hall', type: 'Indoor', cost: '$6 entry', size: 'Full court', surface: 'Wood', hours: '7 AM to 10 PM', facilities: ['Lights', 'Restrooms', 'Changing rooms', 'Parking', 'Seating'], manager: 'u6', coords: [7.491, 9.061] },
  { id: 'k8', city: 'pine', area: 'Hillview', name: 'Hillview Park', type: 'Outdoor', cost: 'Free', size: 'Half court', surface: 'Asphalt', hours: 'Open all day', facilities: ['Seating'], coords: [7.503, 9.072] },
]

// dayOffset is days from today, start is a 24 hour time. Labels like "Today, 6:00 PM" are worked out on load.
const GAME_LIST = [
  { id: 'g1', court: 'k1', dayOffset: 0, start: '19:00', format: '5v5', skill: 'Intermediate', cost: 'Free', open: 3, total: 10, age: 'Adults only', organizer: 'u3' },
  { id: 'g2', court: 'k2', dayOffset: 1, start: '09:00', format: '5v5', skill: 'All levels', cost: '₦1,500', open: 2, total: 10, age: 'Adults only', organizer: 'u1' },
  { id: 'g3', court: 'k3', dayOffset: 0, start: '16:00', format: '3v3', skill: 'Beginner', cost: 'Free', open: 4, total: 6, age: 'Open to 13 and over', organizer: 'u4' },
  { id: 'g4', court: 'k4', dayOffset: 2, start: '19:00', format: '4v4', skill: 'Advanced', cost: 'Free', open: 0, total: 8, age: 'Adults only', organizer: 'u7' },
  { id: 'g5', court: 'k5', dayOffset: 3, start: '14:00', format: '5v5', skill: 'Intermediate', cost: '₦1,000', open: 5, total: 10, age: 'Open to 13 and over', organizer: 'u4' },
  { id: 'g6', court: 'k1', dayOffset: 4, start: '18:30', format: '1v1', skill: 'All levels', cost: 'Free', open: 1, total: 2, age: 'Adults only', organizer: 'u8' },
  { id: 'g7', court: 'k6', dayOffset: 1, start: '10:00', format: '3v3', skill: 'Intermediate', cost: 'Free', open: 2, total: 6, age: 'Open to 13 and over', organizer: 'u7' },
  { id: 'g8', court: 'k7', dayOffset: 5, start: '17:00', format: '5v5', skill: 'Advanced', cost: '$6', open: 4, total: 10, age: 'Adults only', organizer: 'u8' },
  { id: 'g9', court: 'k3', dayOffset: 6, start: '11:00', format: '3v3', skill: 'All levels', cost: 'Free', open: 3, total: 6, age: 'Open to 13 and over', organizer: 'u1' },
  { id: 'g10', court: 'k8', dayOffset: 2, start: '16:30', format: '1v1', skill: 'Beginner', cost: 'Free', open: 1, total: 2, age: 'Open to 13 and over', organizer: 'u3' },
]

export const GAMES = GAME_LIST.map((game) => {
  const startsAt = gameStart(game.dayOffset, game.start)
  return { ...game, startsAt, day: dayLabel(startsAt), time: timeLabel(startsAt), slot: timeOfDay(startsAt) }
})

// A game is upcoming until its start time.
export const isUpcoming = (game, now = new Date()) => game.startsAt > now
export const upcomingGamesAt = (courtId) => GAMES.filter((g) => g.court === courtId && isUpcoming(g))

export const cityById = (id) => CITIES.find((c) => c.id === id) || CITIES[0]
export const courtById = (id) => COURTS.find((c) => c.id === id)
export const gameById = (id) => GAMES.find((g) => g.id === id)
export const personById = (id) => PEOPLE[id] || { name: 'Player', initials: 'P' }
