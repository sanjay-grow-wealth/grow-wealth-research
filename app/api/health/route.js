import { mode, checkoutIssue } from '../../../lib/server/payments.mjs'
import { ready, inTransaction } from '../../../lib/server/database.mjs'
import { reply } from '../../../lib/server/http.mjs'
export const dynamic = 'force-dynamic'
// GoDaddy runtime diagnostics only. Never include configured values in logs or responses.
let nextLogAt = 0
function logDisabledCheckout() {
  const now = Date.now()
  if (now < nextLogAt) return
  nextLogAt = now + 60_000
  console.warn('[GWR checkout]', checkoutIssue())
}

export async function GET() {
  try {
    await ready()
    await inTransaction((c) => c.query('SELECT id FROM gwr_meta WHERE id=1'))
    const gateway = mode()
    if (gateway === 'off' && process.env.PAYMENT_MODE !== 'off') logDisabledCheckout()
    return reply({
      status: 'ok',
      database: 'connected',
      checkout: gateway === 'razorpay_live' ? 'live' : gateway === 'razorpay_test' ? 'sandbox' : 'off',
      paidAccess: gateway === 'razorpay_live' ? 'after_capture' : false,
    })
  } catch (err) {
    console.error('Health check', err.code || err.name)
    return reply({ status: 'unavailable' }, 503)
  }
}
