import { randomBytes, createHash, timingSafeEqual, scrypt, createHmac } from 'node:crypto'
import { promisify } from 'node:util'
import { TOTP, Secret } from 'otpauth'

export class Problem extends Error {
  constructor(message, status = 400) {
    super(message)
    this.status = status
  }
}
export function check(ok, message = 'You do not have permission for this action.', status = 400) {
  if (!ok) throw new Problem(message, status)
}
export function equal(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || !a || !b) return false
  const x = Buffer.from(a),
    y = Buffer.from(b)
  return x.length === y.length && timingSafeEqual(x, y)
}
export const digest = (x) => createHash('sha256').update(x).digest('hex')
export const random = () => randomBytes(32).toString('hex')
export const proof = (uid, code) =>
  createHmac('sha256', process.env.AUTH_SECRET)
    .update(uid + '|' + code)
    .digest('hex')
export async function password(v, salt = random()) {
  check(
    typeof v === 'string' && v.length >= 12 && v.length <= 128,
    'Choose a password of 12–128 characters.',
  )
  const key = await promisify(scrypt)(v, salt, 32, { N: 65536, r: 8, p: 2, maxmem: 96 * 1024 * 1024 })
  return salt + ':' + key.toString('hex')
}
export async function matches(v, hash) {
  if (!hash || typeof v !== 'string' || v.length < 12 || v.length > 128) return false
  return equal(await password(v, hash.split(':')[0]), hash)
}
export function totp(email, key = process.env.ADMIN_TOTP_SECRET) {
  return new TOTP({
    issuer: 'Grow Wealth Research',
    label: email,
    algorithm: 'SHA1',
    digits: 6,
    period: 30,
    secret: Secret.fromBase32(key),
  })
}
export function requireSecondFactor(u, input) {
  const time = Date.now(),
    token = String(input || '')
  const d = totp(u.email).validate({ token, timestamp: time, window: 1 })
  const step = Math.floor(time / 30000) + (d || 0)
  check(
    d !== null && step > (u.lastOtp || 0),
    'Enter a fresh six-digit code from the owner authenticator.',
    401,
  )
  u.lastOtp = step
}
export function origin() {
  const u = new URL(process.env.APP_URL)
  if (!['localhost', '127.0.0.1', '[::1]'].includes(u.hostname) && u.protocol !== 'https:')
    throw Error('Set an HTTPS site URL.')
  return u.origin
}
export function owner() {
  const e = process.env,
    email = (e.ADMIN_EMAIL || '').trim().toLowerCase()
  if (
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    !/^[a-f0-9]{64}:[a-f0-9]{64}$/.test(e.ADMIN_PASSWORD_HASH || '') ||
    !/^[A-Z2-7]{32,}$/.test(e.ADMIN_TOTP_SECRET || '') ||
    e.AUTH_SECRET?.length < 32 ||
    !e.AUTH_SECRET
  )
    throw Error('Run npm run setup and configure the private values in .env.')
  origin()
  return {
    id: 'owner',
    name: 'Sanjay Gupta',
    role: 'owner',
    email,
    active: true,
    verified: true,
    channels: ['Email'],
    created: new Date().toISOString(),
    password: e.ADMIN_PASSWORD_HASH,
  }
}
