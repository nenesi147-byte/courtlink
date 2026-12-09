// Reasons a player can give when reporting something. The keys match the database.
export const REPORT_REASONS = [
  { key: 'harassment', label: 'Harassment, threats or bullying' },
  { key: 'inappropriate', label: 'Offensive or inappropriate' },
  { key: 'unsafe', label: 'Unsafe, especially for young players' },
  { key: 'fake', label: 'Fake or misleading' },
  { key: 'spam', label: 'Spam or a scam' },
  { key: 'other', label: 'Something else' },
]

export const REASON_LABEL = Object.fromEntries(REPORT_REASONS.map((r) => [r.key, r.label]))

export const KIND_LABEL = { player: 'Player', game: 'Game', court: 'Court', chat: 'Chat', review: 'Review' }
