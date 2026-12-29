import { after } from 'next/server'
import { apply, snapshot, userOf, tick, orderFor, finishOrder } from '../../../lib/engine.mjs'
import {
  body,
  requestGuard,
  sessionID,
  cookie,
  rate,
  reply,
  failure,
} from '../../../lib/server/http.mjs'
import { inTransaction, loadState, ready, save } from '../../../lib/server/database.mjs'
import { capabilities, deliver, device, email } from '../../../lib/server/notifications.mjs'
import { check, origin } from '../../../lib/server/security.mjs'
import {
  createRemote,
  paymentDetails,
  orderDetails,
  refundDetails,
  mode,
} from '../../../lib/server/payments.mjs'
export const runtime = 'nodejs'
async function read(sid) {
  return inTransaction(async (c) => {
    const s = await loadState(c, sid)
    tick(s)
    const data = snapshot(s, sid)
    if (data.me) {
      data.channels = capabilities()
      if (mode() !== 'off' && data.me.role === 'customer') data.checkoutKey = process.env.RAZORPAY_KEY_ID
    }
    return data
  })
}
export async function GET(req) {
  try {
    await ready()
    const sid = sessionID(req)
    const rev = req.nextUrl.searchParams.get('rev')
    if (rev && /^\d+$/.test(rev)) {
      const current = await inTransaction(async (c) => {
        const [[m]] = await c.query("SELECT JSON_VALUE(payload,'$.rev') AS rev FROM gwr_meta WHERE id=1")
        if (String(m.rev) !== rev) return false
        if (!sid) return !req.nextUrl.searchParams.get('logged')
        const [[row]] = await c.execute('SELECT 1 FROM gwr_sessions WHERE sid=? AND expires>?', [
          sid,
          Date.now(),
        ])
        return !!row && req.nextUrl.searchParams.get('logged') === '1'
      })
      if (current) return reply({ unchanged: true })
    }
    return reply({ data: await read(sid) })
  } catch (err) {
    return failure(err)
  }
}
const commerce = ['payments', 'people', 'plans', 'subs', 'leads', 'templates']
const subsets = {
  trackCase: ['complaints', 'people', 'templates'],
  login: ['people', 'plans'],
  logout: ['people'],
  changeOwnerPassword: ['people'],
  register: ['people', 'plans'],
  recover: ['people'],
  requestCode: ['people'],
  verifyEmail: ['people'],
  resetPassword: ['people'],
  profile: ['people'],
  select: ['people', 'plans'],
  consent: ['people', 'plans'],
  enquiry: ['people', 'leads', 'plans', 'templates'],
  assign: ['people', 'leads', 'templates'],
  abandon: ['people', 'payments'],
  complaint: ['people', 'templates'],
  push: ['people'],
  prices: ['people', 'plans'],
  plan: ['people', 'plans'],
  ledger: ['people', 'ledger'],
  website: ['people'],
  settings: ['people'],
  billingAccess: ['people', 'templates'],
  staff: ['people', 'leads'],
  lead: ['people', 'leads', 'templates'],
  import: ['people', 'leads'],
  addLead: ['people', 'leads'],
  reply: ['people', 'complaints', 'templates'],
  reference: ['people', 'plans', 'payments'],
  pay: commerce,
  resumeOrder: commerce,
  verifyOrder: commerce,
  checkOrder: commerce,
  cancel: commerce,
  refund: commerce,
}
async function remoteStatus(sid, actor, a, p) {
  const o = await inTransaction(async (c) => {
    const s = await loadState(c, sid)
    check(actor && userOf(s, sid)?.id === actor, 'Sign in again.', 401)
    return orderFor(s, sid, a, p)
  })
  if (a === 'verifyOrder') return paymentDetails(o, p)
  if (a === 'refund') return refundDetails(o, true)
  if (o.status === 'Refund pending') return refundDetails(o, false)
  if (o.invoice || !o.ref) return null
  return orderDetails(o)
}
async function registerOrder(o) {
  // Reserve under the DB lock, then release it while the external request is in flight.
  let remote, problem
  try {
    remote = await createRemote(o)
  } catch (e) {
    problem = e
  }
  await inTransaction(async (c) => {
    const s = await loadState(c, '', true, '', ['payments'])
    finishOrder(s, o.id, remote)
    await save(c, s)
  })
  if (problem) throw problem
}
export async function POST(req) {
  try {
    requestGuard(req)
    const { action, input = {}, actor = '' } = JSON.parse((await body(req)).toString('utf8')) || {}
    check(
      typeof action === 'string' &&
        /^[a-zA-Z]{2,20}$/.test(action) &&
        input &&
        typeof input === 'object' &&
        !Array.isArray(input),
      'Invalid action.',
    )
    const sid = sessionID(req)
    check(
      sid ||
        ['enquiry', 'complaint', 'trackCase', 'login', 'register', 'recover', 'resetPassword'].includes(
          action,
        ),
      'Please sign in.',
      401,
    )
    await ready()
    await rate(req, action, input, sid)
    const ctx = { smtp: capabilities().smtp, device }
    if (['verifyOrder', 'refund', 'checkOrder', 'resumeOrder'].includes(action)) {
      ctx.entity = await remoteStatus(sid, actor, action, input)
    }
    const result = await inTransaction(async (c) => {
      const s = await loadState(
        c,
        sid,
        true,
        '',
        Object.hasOwn(subsets, action) ? subsets[action] : null,
      )
      const signedIn = userOf(s, sid)
      check(actor === (signedIn?.id || ''), 'Session changed. Refresh and try again.', 409)
      const before = s.rev
      tick(s)
      const out = await apply(s, sid, action, input, ctx)
      if (action === 'changeOwnerPassword') {
        // loadState only loads the requesting session. Revoke every owner session in this transaction.
        await c.execute('DELETE FROM gwr_sessions WHERE uid=?', [signedIn.id])
      } else if (out.token !== sid) {
        if (sid) await c.execute('DELETE FROM gwr_sessions WHERE sid=?', [sid])
        if (out.token) {
          const x = s.sessions[out.token]
          await c.execute('INSERT INTO gwr_sessions(sid,uid,expires,version) VALUES (?,?,?,?)', [
            out.token,
            x.id,
            x.expires,
            x.version,
          ])
        }
      }
      if (['resetPassword', 'staff'].includes(action))
        await c.query('DELETE t FROM gwr_sessions t JOIN gwr_people u ON u.rid=t.uid WHERE t.uid=?', [
          action === 'staff'
            ? input.id || ''
            : s.people.find((u) => u.email === input.email?.trim().toLowerCase())?.id || '',
        ])
      if (before !== s.rev) await save(c, s)
      return { ...out, queue: s.messages.some((m) => m.status === 'Queued') }
    })
    if (ctx.newOrder) await registerOrder(ctx.newOrder)
    if (ctx.mail)
      after(async () => {
        try {
          await email(ctx.mail)
        } catch {
          console.warn('Verification mail unavailable')
        }
      })
    if (result.queue || ['run', 'resend'].includes(action))
      after(async () => {
        try {
          await deliver()
        } catch {
          console.warn('Delivery deferred')
        }
      })
    const response = reply({
      data: await read(result.token),
      ref: result.ref,
      msg: result.msg,
      caseKey: ctx.caseKey,
      caseView: ctx.caseView,
    })
    if (result.token !== sid)
      response.cookies.set(cookie, ctx.cookie || '', {
        httpOnly: true,
        sameSite: 'lax',
        path: '/',
        secure: origin().startsWith('https:'),
        maxAge: result.token ? 86400 : 0,
      })
    return response
  } catch (err) {
    return failure(err)
  }
}
