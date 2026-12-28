import { NextResponse } from 'next/server'
import { check, Problem, digest, origin } from './security.mjs'
import { throttle } from './database.mjs'

export const cookie = 'gwr_session'
export const sessionID = (req) =>
  req.cookies.get(cookie)?.value ? digest(req.cookies.get(cookie).value) : ''
export const reply = (data, status = 200) =>
  NextResponse.json(data, {
    status,
    headers: { 'Cache-Control': 'private, no-store, max-age=0', Vary: 'Cookie' },
  })
export function failure(err) {
  if (err instanceof Problem) return reply({ error: err.message }, err.status)
  if (err instanceof SyntaxError) return reply({ error: 'Invalid request format.' }, 400)
  console.error('Desk operation unavailable', err.code || err.name)
  return reply({ error: 'Service temporarily unavailable. Please retry or contact the desk.' }, 503)
}
export async function body(req, limit = 400000) {
  check(
    (req.headers.get('content-type') || '').split(';')[0] === 'application/json',
    'A JSON request is required.',
    415,
  )
  check(Number(req.headers.get('content-length') || 0) <= limit, 'Request too large.', 413)
  let n = 0
  const chunks = []
  if (req.body)
    for await (const part of req.body) {
      n += part.length
      check(n <= limit, 'Request too large.', 413)
      chunks.push(part)
    }
  return Buffer.concat(chunks)
}
export function requestGuard(req) {
  check(
    req.headers.get('origin') === origin() &&
      req.headers.get('x-gwr') === '1' &&
      req.headers.get('sec-fetch-site') !== 'cross-site',
    'Please use the configured site address.',
    403,
  )
}
export async function rate(req, action, input, sid) {
  if (action === 'changeOwnerPassword') return throttle('owner-password:' + sid, 5, 600)
  const name = process.env.TRUSTED_IP_HEADER
  const ip = name && req.headers.get(name)?.split(',').at(-1).trim()
  const key = ip || 'shared'
  const auth = ['login', 'register', 'recover', 'resetPassword', 'requestCode', 'verifyEmail'].includes(
    action,
  )
  if (auth || !sid || ['enquiry', 'complaint'].includes(action)) {
    await throttle(key + (auth ? '_accounts' : '_forms'), ip ? 25 : 100, 300)
    if (auth)
      await throttle(
        'auth:' +
          action +
          '|' +
          String(['verifyEmail', 'requestCode'].includes(action) ? sid : input.email || sid)
            .trim()
            .toLowerCase()
            .slice(0, 160),
        ['recover', 'requestCode'].includes(action) ? 3 : 8,
        600,
      )
    else if (input.phone || input.email)
      await throttle('form:' + String(input.phone || input.email).slice(0, 160), 6, 300)
  } else await throttle('session:' + sid, 120, 60)
}
