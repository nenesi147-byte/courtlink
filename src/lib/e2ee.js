// End to end encryption for private chats, using only the browser's built in Web Crypto.
//
// How it works:
// - Each account has a key pair (ECDH on the P-256 curve). The public half is stored on CourtLink so
//   others can write to you. The private half stays in your browsers and never reaches CourtLink.
// - Two people work out the same chat key from their own private key and the other's public key,
//   without sending it anywhere (that's what ECDH does). It's stretched with HKDF and tied to the chat.
// - Every message gets its own key, made from the chat key and a random salt. The message is locked
//   with AES-GCM, which also detects any change to it. The lock is tied to the chat and the sender,
//   so a message can't be moved to another chat or passed off as someone else's.
// - Reporting a chat sends CourtLink the per message keys of the reported messages only. Those keys
//   open those messages and nothing else.
// - A recovery key (shown once, saved by you) locks a copy of your private key that CourtLink keeps.
//   CourtLink can't open that copy without the recovery key.
// - A new device can also get your private key from a signed in device: the new device shows a code,
//   you type it on the old one, and the key travels locked to the new device's temporary key.

const subtle = globalThis.crypto?.subtle
const enc = new TextEncoder()
const dec = new TextDecoder()
const ECDH = { name: 'ECDH', namedCurve: 'P-256' }

export const e2eeSupported = Boolean(subtle && globalThis.indexedDB)

// ---------- bytes and text ----------

export function toB64(bytes) {
  const u = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)
  let s = ''
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000))
  return btoa(s)
}

export function fromB64(text) {
  const s = atob(text)
  const u = new Uint8Array(s.length)
  for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i)
  return u
}

const random = (n) => crypto.getRandomValues(new Uint8Array(n))

// Base32 without padding (A-Z and 2-7): easy to read out and type.
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
function toB32(bytes) {
  let bits = 0
  let value = 0
  let out = ''
  for (const b of bytes) {
    value = (value << 8) | b
    bits += 8
    while (bits >= 5) {
      out += B32[(value >>> (bits - 5)) & 31]
      bits -= 5
    }
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31]
  return out
}
function fromB32(text) {
  let bits = 0
  let value = 0
  const out = []
  for (const ch of text) {
    const i = B32.indexOf(ch)
    if (i < 0) return null
    value = (value << 5) | i
    bits += 5
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255)
      bits -= 8
    }
  }
  return new Uint8Array(out)
}

// ---------- the account key pair ----------

export async function newIdentity() {
  const pair = await subtle.generateKey(ECDH, true, ['deriveBits'])
  const jwk = await subtle.exportKey('jwk', pair.publicKey)
  return { privateKey: pair.privateKey, publicJwk: { kty: 'EC', crv: 'P-256', x: jwk.x, y: jwk.y } }
}

function importPublic(jwk) {
  return subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x: jwk.x, y: jwk.y, ext: true }, ECDH, false, [])
}

async function importPrivate(pkcs8) {
  return subtle.importKey('pkcs8', pkcs8, ECDH, true, ['deriveBits'])
}

// The public half of a private key, to check a restored key is the one CourtLink has on file.
async function publicOf(privateKey) {
  const jwk = await subtle.exportKey('jwk', privateKey)
  return { x: jwk.x, y: jwk.y }
}

export async function sameKey(privateKey, publicJwk) {
  const mine = await publicOf(privateKey)
  return mine.x === publicJwk?.x && mine.y === publicJwk?.y
}

async function hkdfBits(secret, salt, info) {
  const base = await subtle.importKey('raw', secret, 'HKDF', false, ['deriveBits'])
  return new Uint8Array(await subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info: enc.encode(info) }, base, 256))
}

const aesKey = (raw, uses) => subtle.importKey('raw', raw, 'AES-GCM', false, uses)

// ---------- chats and messages ----------

// The key two people share for one chat. Both sides get the same result.
export async function chatKey(myPrivate, theirPublicJwk, userA, userB) {
  const shared = await subtle.deriveBits({ name: 'ECDH', public: await importPublic(theirPublicJwk) }, myPrivate, 256)
  const raw = await hkdfBits(new Uint8Array(shared), enc.encode(`${userA}:${userB}`), 'courtlink chat v1')
  return subtle.importKey('raw', raw, 'HKDF', false, ['deriveBits'])
}

// A message's own key: the only thing a report shares.
export async function messageKey(chat, saltB64) {
  const bits = await subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: fromB64(saltB64), info: enc.encode('courtlink message v1') }, chat, 256)
  return new Uint8Array(bits)
}

const aad = (userA, userB, sender) => enc.encode(`${userA}:${userB}:${sender}`)

// Locks a message. payload: { t: text, g: game id, p: [{ path, k, iv }] for photos,
// v: { path, k, iv, d, w, h, type, poster } for a video, whose poster is the path of one of the photos }.
export async function sealMessage(chat, { userA, userB, sender }, payload) {
  const salt = toB64(random(16))
  const iv = random(12)
  const key = await aesKey(await messageKey(chat, salt), ['encrypt'])
  const ct = await subtle.encrypt({ name: 'AES-GCM', iv, additionalData: aad(userA, userB, sender) }, key, enc.encode(JSON.stringify(payload)))
  return { body: toB64(ct), salt, iv: toB64(iv) }
}

// Opens a message with its own key (from the chat key, or from a report).
export async function openMessage(rawKey, { userA, userB, sender, body, iv }) {
  const key = await aesKey(rawKey, ['decrypt'])
  const pt = await subtle.decrypt({ name: 'AES-GCM', iv: fromB64(iv), additionalData: aad(userA, userB, sender) }, key, fromB64(body))
  const payload = JSON.parse(dec.decode(pt))
  return {
    t: typeof payload.t === 'string' ? payload.t : '',
    g: typeof payload.g === 'string' ? payload.g : null,
    p: Array.isArray(payload.p) ? payload.p.filter((x) => x && typeof x.path === 'string' && typeof x.k === 'string' && typeof x.iv === 'string') : [],
    v: videoOf(payload.v),
  }
}

// A video as it travels in a message, or null if that part is missing or damaged.
function videoOf(v) {
  if (!v || typeof v.path !== 'string' || typeof v.k !== 'string' || typeof v.iv !== 'string') return null
  const number = (n) => (Number.isFinite(n) && n > 0 ? n : 0)
  return {
    path: v.path,
    k: v.k,
    iv: v.iv,
    d: number(v.d),
    w: number(v.w),
    h: number(v.h),
    type: v.type === 'video/webm' ? 'video/webm' : 'video/mp4',
    poster: typeof v.poster === 'string' ? v.poster : null,
  }
}

// ---------- photos and videos ----------

// Each photo gets its own random key, which travels inside the (encrypted) message.
export async function sealPhoto(blob) {
  const raw = random(32)
  const iv = random(12)
  const ct = await subtle.encrypt({ name: 'AES-GCM', iv }, await aesKey(raw, ['encrypt']), await blob.arrayBuffer())
  return { blob: new Blob([ct], { type: 'application/octet-stream' }), k: toB64(raw), iv: toB64(iv) }
}

export async function openBlob(buffer, k, iv, type) {
  const pt = await subtle.decrypt({ name: 'AES-GCM', iv: fromB64(iv) }, await aesKey(fromB64(k), ['decrypt']), buffer)
  return new Blob([pt], { type })
}

export const openPhoto = (buffer, k, iv) => openBlob(buffer, k, iv, 'image/jpeg')

// ---------- recovery key ----------

// 120 random bits, shown as six groups of four: ABCD-EFGH-…
export function newRecoveryKey() {
  return toB32(random(15)).match(/.{4}/g).join('-')
}

// Accepts the key typed with or without dashes, spaces or lower case. 0, 1 and 8 are read as O, I and B.
export function parseRecoveryKey(text) {
  const clean = String(text || '')
    .toUpperCase()
    .replace(/[\s-]/g, '')
    .replace(/0/g, 'O')
    .replace(/1/g, 'I')
    .replace(/8/g, 'B')
  if (clean.length !== 24) return null
  return fromB32(clean)
}

export async function lockWithRecoveryKey(privateKey, recoveryText) {
  const secret = parseRecoveryKey(recoveryText)
  const salt = random(16)
  const iv = random(12)
  const key = await aesKey(await hkdfBits(secret, salt, 'courtlink backup v1'), ['encrypt'])
  const ct = await subtle.encrypt({ name: 'AES-GCM', iv }, key, await subtle.exportKey('pkcs8', privateKey))
  return { v: 1, salt: toB64(salt), iv: toB64(iv), ct: toB64(ct) }
}

// Returns the private key, or null if the recovery key doesn't fit.
export async function unlockWithRecoveryKey(backup, recoveryText) {
  const secret = parseRecoveryKey(recoveryText)
  if (!secret || backup?.v !== 1) return null
  try {
    const key = await aesKey(await hkdfBits(secret, fromB64(backup.salt), 'courtlink backup v1'), ['decrypt'])
    const pkcs8 = await subtle.decrypt({ name: 'AES-GCM', iv: fromB64(backup.iv) }, key, fromB64(backup.ct))
    return await importPrivate(pkcs8)
  } catch {
    return null
  }
}

// ---------- linking a new device ----------

// The code the new device shows: a fingerprint of its temporary key, so the old device can check
// it's sending your key to the device in front of you.
export async function linkCode(tempPublicJwk) {
  const digest = new Uint8Array(await subtle.digest('SHA-256', enc.encode(`${tempPublicJwk.x}.${tempPublicJwk.y}`)))
  return toB32(digest).slice(0, 10)
}

export function formatLinkCode(code) {
  return `${code.slice(0, 5)} ${code.slice(5)}`
}

export async function newLinkRequest() {
  const temp = await newIdentity()
  return { temp, code: await linkCode(temp.publicJwk) }
}

// On the signed in device: locks your private key to the new device's temporary key.
export async function lockForDevice(privateKey, tempPublicJwk) {
  const eph = await newIdentity()
  const shared = await subtle.deriveBits({ name: 'ECDH', public: await importPublic(tempPublicJwk) }, eph.privateKey, 256)
  const salt = random(16)
  const iv = random(12)
  const key = await aesKey(await hkdfBits(new Uint8Array(shared), salt, 'courtlink link v1'), ['encrypt'])
  const ct = await subtle.encrypt({ name: 'AES-GCM', iv }, key, await subtle.exportKey('pkcs8', privateKey))
  return { v: 1, epk: eph.publicJwk, salt: toB64(salt), iv: toB64(iv), ct: toB64(ct) }
}

// On the new device: opens what the signed in device sent.
export async function openFromDevice(wrapped, tempPrivate) {
  try {
    const shared = await subtle.deriveBits({ name: 'ECDH', public: await importPublic(wrapped.epk) }, tempPrivate, 256)
    const key = await aesKey(await hkdfBits(new Uint8Array(shared), fromB64(wrapped.salt), 'courtlink link v1'), ['decrypt'])
    const pkcs8 = await subtle.decrypt({ name: 'AES-GCM', iv: fromB64(wrapped.iv) }, key, fromB64(wrapped.ct))
    return await importPrivate(pkcs8)
  } catch {
    return null
  }
}

// ---------- this browser's copy ----------

const DB = 'courtlink-keys'
const STORE = 'keys'

function db() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1)
    req.onupgradeneeded = () => req.result.createObjectStore(STORE)
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

async function run(mode, fn) {
  const handle = await db()
  try {
    return await new Promise((resolve, reject) => {
      const tx = handle.transaction(STORE, mode)
      const req = fn(tx.objectStore(STORE))
      tx.oncomplete = () => resolve(req?.result)
      tx.onerror = () => reject(tx.error)
      tx.onabort = () => reject(tx.error)
    })
  } finally {
    handle.close()
  }
}

// { keyId, privateKey, publicJwk, recovery? } for this account on this browser.
export const loadLocal = (userId) => run('readonly', (s) => s.get(userId))
export const saveLocal = (userId, record) => run('readwrite', (s) => s.put(record, userId))
export const removeLocal = (userId) => run('readwrite', (s) => s.delete(userId))
