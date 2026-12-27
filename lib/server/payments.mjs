import { createHmac } from 'node:crypto'
import { check, equal, Problem } from './security.mjs'
import { total } from '../catalog.mjs'
import { kyc } from './kyc.mjs'

export function mode() {
  const m = process.env.PAYMENT_MODE || 'mock'
  if (m === 'mock' || m === 'off') return m
  if (
    m === 'razorpay_test' &&
    /^rzp_test_[A-Za-z0-9]+$/.test(process.env.RAZORPAY_KEY_ID || '') &&
    process.env.RAZORPAY_KEY_SECRET &&
    process.env.RAZORPAY_WEBHOOK_SECRET
  )
    return m
  // A live credential or mistyped mode never silently enables money collection.
  return 'off'
}
export function approvedForLive(user, quote) {
  return (
    kyc().available &&
    kyc().canActivate(user, quote) &&
    user?.verified &&
    !user.hold &&
    !!quote?.consent?.verifiedSignature
  )
}
function requireTest() {
  check(mode() === 'razorpay_test', 'Razorpay test credentials are not configured.', 503)
}
function signature(message, key) {
  return createHmac('sha256', key).update(message).digest('hex')
}
async function request(path, body) {
  requireTest()
  const auth = Buffer.from(process.env.RAZORPAY_KEY_ID + ':' + process.env.RAZORPAY_KEY_SECRET).toString(
    'base64',
  )
  try {
    const r = await fetch('https://api.razorpay.com/v1/' + path, {
      method: body ? 'POST' : 'GET',
      signal: AbortSignal.timeout(7000),
      redirect: 'error',
      cache: 'no-store',
      headers: { authorization: 'Basic ' + auth, 'content-type': 'application/json' },
      body: body && JSON.stringify(body),
    })
    if (!r.ok) throw Error()
    return await r.json()
  } catch {
    throw new Problem('Razorpay test service unavailable. Check your orders before retrying.', 502)
  }
}
export async function createRemote(o) {
  const amount = Math.round(total(o.base) * 100)
  const order = await request('orders', { amount, currency: 'INR', receipt: o.id })
  check(
    /^order_[A-Za-z0-9]+$/.test(order.id) && order.currency === 'INR' && order.amount === amount,
    'Unexpected order response.',
    502,
  )
  return order.id
}
export function validCheckout(o, p) {
  requireTest()
  check(
    o?.gateway === 'razorpay_test' &&
      o.ref === p.razorpay_order_id &&
      /^pay_[A-Za-z0-9]+$/.test(p.razorpay_payment_id) &&
      equal(
        signature(o.ref + '|' + p.razorpay_payment_id, process.env.RAZORPAY_KEY_SECRET),
        p.razorpay_signature,
      ),
    'Could not verify checkout.',
    403,
  )
}
export async function paymentDetails(o, p) {
  validCheckout(o, p)
  return request('payments/' + p.razorpay_payment_id)
}
export function webhook(raw, sig) {
  requireTest()
  check(
    equal(signature(raw, process.env.RAZORPAY_WEBHOOK_SECRET), sig),
    'Invalid webhook signature.',
    403,
  )
  const data = JSON.parse(raw)
  if (!['payment.captured', 'order.paid', 'payment.failed'].includes(data.event)) return null
  const payment = data.payload?.payment?.entity
  check(payment && payment.order_id, 'No payment details.')
  return payment
}
export function verifyDetails(o, entity) {
  check(
    o?.test &&
      o.gateway === 'razorpay_test' &&
      entity?.order_id === o.ref &&
      /^pay_[A-Za-z0-9]+$/.test(entity.id) &&
      entity.amount === Math.round(o.amount * 100) &&
      entity.currency === 'INR',
    'The payment does not match the saved order.',
    409,
  )
  if (entity.status === 'failed') return 'Failed'
  return entity.status === 'captured' && entity.captured === true ? 'Paid' : 'Pending'
}
