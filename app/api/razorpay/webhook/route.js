import { after } from 'next/server'
import { ready, inTransaction, loadState, save } from '../../../../lib/server/database.mjs'
import { webhook } from '../../../../lib/server/payments.mjs'
import { settle } from '../../../../lib/engine.mjs'
import { deliver } from '../../../../lib/server/notifications.mjs'
import { body, reply, failure } from '../../../../lib/server/http.mjs'
export async function POST(req) {
  try {
    const payment = webhook(await body(req, 120000), req.headers.get('x-razorpay-signature'))
    if (!payment) return reply({ ok: true })
    await ready()
    const changed = await inTransaction(async (c) => {
      const s = await loadState(c, '', true, '', ['payments', 'people', 'templates', 'subs', 'leads'])
      if (!settle(s, payment)) return false
      await save(c, s)
      return true
    })
    if (changed)
      after(async () => {
        await deliver()
      })
    return reply({ ok: true })
  } catch (e) {
    return failure(e)
  }
}
