// Test-process entry point only. Production never imports this module.
// Exits unless explicitly launched with disposable loopback credentials.
const env = process.env
if (
  env.GWR_TEST_LOCAL !== 'yes' ||
  env.RAZORPAY_KEY_ID !== 'rzp_test_LocalOnly' ||
  !/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(env.APP_URL) ||
  !['localhost', '127.0.0.1'].includes(env.DB_HOST) ||
  env.DATABASE_URL ||
  env.SMTP_HOST
)
  throw Error('Use an isolated disposable loopback MySQL instance and local-only credentials.')
const original = globalThis.fetch
const { randomBytes } = require('node:crypto')
const orders = new Map(),
  refunds = new Map()
globalThis.fetch = async (url, init = {}) => {
  const link = new URL(typeof url === 'string' ? url : url.url || url.toString(), env.APP_URL)
  if (link.hostname !== 'api.razorpay.com') return original(url, init)
  const headers = new Headers(init.headers)
  if (
    headers.get('authorization') !==
    'Basic ' + Buffer.from(env.RAZORPAY_KEY_ID + ':' + env.RAZORPAY_KEY_SECRET).toString('base64')
  )
    return new Response(null, { status: 401 })
  const [, version, resource, id, sub, refundId] = link.pathname.split('/')
  if (version !== 'v1') throw Error('Expected Razorpay API v1')
  const data = init.body ? JSON.parse(init.body) : null
  if (resource === 'orders' && !id && data) {
    if (!data.receipt || data.currency !== 'INR' || !Number.isInteger(data.amount))
      throw Error('Invalid request')
    const ref = 'order_' + randomBytes(7).toString('hex')
    orders.set(ref, data)
    return Response.json({ ...data, id: ref })
  }
  if (resource === 'orders' && sub === 'payments') return Response.json({ items: [] })
  if (resource === 'payments') {
    const order_id = 'order_' + id.slice(4),
      o = orders.get(order_id)
    if (!o) return new Response(null, { status: 404 })
    if (!sub)
      return Response.json({
        id,
        order_id,
        amount: o.amount,
        currency: 'INR',
        method: 'upi',
        status: 'captured',
        captured: true,
      })
    if (sub === 'refund') {
      if (headers.get('X-Refund-Idempotency') !== data.receipt || data.amount !== o.amount)
        throw Error('Invalid refund')
      const re = {
        id: 'rfnd_' + id.slice(4),
        payment_id: id,
        amount: o.amount,
        currency: 'INR',
        status: 'pending',
      }
      refunds.set(re.id, re)
      return Response.json(re)
    }
    if (sub === 'refunds' && refunds.has(refundId))
      return Response.json({ ...refunds.get(refundId), status: 'processed' })
  }
  return new Response(null, { status: 404 })
}
