import { mode } from '../../../lib/server/payments.mjs'
import { ready, inTransaction } from '../../../lib/server/database.mjs'
import { reply } from '../../../lib/server/http.mjs'
export const dynamic = 'force-dynamic'
// GoDaddy runtime diagnostics only. Never include configured values in logs or responses.
let nextLogAt = 0
function logDisabledCheckout() {
  const now = Date.now()
  if (now < nextLogAt) return
  nextLogAt = now + 60_000
  const env = process.env
  const problems = []
  if (!env.PAYMENT_MODE?.trim()) problems.push('PAYMENT_MODE missing or blank')
  else if (env.PAYMENT_MODE !== 'razorpay_test')
    problems.push('PAYMENT_MODE must be exactly razorpay_test for sandbox checkout')
  if (!env.RAZORPAY_KEY_ID?.trim()) problems.push('RAZORPAY_KEY_ID missing or blank')
  else if (!/^rzp_test_[A-Za-z0-9]+$/.test(env.RAZORPAY_KEY_ID))
    problems.push('RAZORPAY_KEY_ID does not match the expected Test Mode format')
  if (!env.RAZORPAY_KEY_SECRET?.trim()) problems.push('RAZORPAY_KEY_SECRET missing or blank')
  console.warn('[GWR checkout]', problems.join(' | ') || 'Review the server checkout mode rules')
}

export async function GET() {
  try {
    await ready()
    await inTransaction((c) => c.query('SELECT id FROM gwr_meta WHERE id=1'))
    const sandbox = mode() === 'razorpay_test'
    if (!sandbox) logDisabledCheckout()
    return reply({
      status: 'ok',
      database: 'connected',
      checkout: sandbox ? 'sandbox' : 'off',
      paidAccess: false,
    })
  } catch (err) {
    console.error('Health check', err.code || err.name)
    return reply({ status: 'unavailable' }, 503)
  }
}
