// "Hide strong language": swear words and slurs in your chats show as asterisks, for you only.
// Chats are end to end encrypted, so this runs in your browser after a message is opened. It never
// changes what anyone sent, and turning the setting off shows the words again.
//
// Each word is checked on its own, so ordinary words that happen to contain a strong one (like
// "Scunthorpe") are left alone. Common ways of dodging a filter are caught too: repeated letters
// ("fuuuck"), symbols for letters ("sh!t", "$hit", "a$$hole") and a star for a vowel ("f*ck").

// Found anywhere inside a word: "fucking", "motherfucker", "bullshit".
const INSIDE = ['fuck', 'shit', 'bitch', 'nigger', 'nigga', 'faggot', 'asshole', 'arsehole', 'wanker', 'cocksucker', 'dickhead', 'whore', 'slut']

// Only as a whole word, with an ending like s, ed or y: "cunts", but not "Scunthorpe".
const WHOLE = ['cunt', 'twat', 'dick', 'pussy', 'bastard', 'fag', 'retard', 'bollocks', 'jackass', 'dumbass', 'ashawo', 'oloshi', 'olosho']
const ENDINGS = '(?:s|es|ed|ing|y|ies)?'

// Symbols that stand in for letters.
const LOOKALIKE = { a: 'a@4*', e: 'e3*', i: 'i1!|*', o: 'o0*', u: 'uv*', s: 's$5', t: 't7', g: 'g9', b: 'b8' }

const escapeClass = (chars) => chars.replace(/[\\\]^-]/g, '\\$&')
const pattern = (word) => [...word].map((ch) => `[${escapeClass(LOOKALIKE[ch] || ch)}]+`).join('')

const INSIDE_RE = new RegExp(`(?:${INSIDE.map(pattern).join('|')})`, 'i')
const WHOLE_RE = new RegExp(`^(?:${WHOLE.map(pattern).join('|')})${ENDINGS}$`, 'i')

// Letters, numbers and the symbols people swap in for letters.
const TOKEN = /[\p{L}\p{N}@$*!|]+/gu

function isStrong(word) {
  return INSIDE_RE.test(word) || WHOLE_RE.test(word)
}

export function hideStrongWords(text) {
  if (!text) return text
  return text.replace(TOKEN, (token) => {
    // Punctuation at the end ("shit!") stays visible; only the word is hidden.
    const core = token.replace(/[!|*]+$/, '')
    if (!core || !isStrong(core)) return token
    return '*'.repeat([...core].length) + token.slice(core.length)
  })
}
