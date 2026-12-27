import { after } from 'next/server'
import { apply, snapshot, userOf, tick } from '../../../lib/engine.mjs'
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
import { createRemote, paymentDetails, mode } from '../../../lib/server/payments.mjs'
export const runtime = 'nodejs'
async function read(sid) {
  return inTransaction(async (c) => {
    const s = await loadState(c, sid)
    tick(s)
    const data = snapshot(s, sid)
    if (data.me) {
      data.channels = capabilities()
      if (mode() === 'razorpay_test') data.checkoutKey = process.env.RAZORPAY_KEY_ID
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
const subsets = {
  trackCase: ['complaints', 'people', 'templates'],
  login: ['people'],
  logout: ['people'],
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
  staff: ['people', 'leads'],
  lead: ['people', 'leads', 'templates'],
  import: ['people', 'leads'],
  addLead: ['people', 'leads'],
  reply: ['people', 'complaints', 'templates'],
  pay: ['people', 'payments', 'plans', 'templates'],
  manual: ['people', 'payments', 'plans', 'templates'],
  resolve: ['people', 'payments', 'templates'],
  verifyOrder: ['people', 'payments', 'templates'],
  cancel: ['people', 'payments'],
  refund: ['people', 'payments'],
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
    const ctx = { smtp: capabilities().smtp, device, createRemote, paymentDetails }
    const result = await inTransaction(async (c) => {
      const s = await loadState(
        c,
        sid,
        true,
        '',
        Object.hasOwn(subsets, action) ? subsets[action] : null,
      )
      check(actor === (userOf(s, sid)?.id || ''), 'Session changed. Refresh and try again.', 409)
      tick(s)
      const out = await apply(s, sid, action, input, ctx)
      if (out.token !== sid) {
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
      await save(c, s)
      return { ...out, queue: s.messages.some((m) => m.status === 'Queued') }
    })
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
