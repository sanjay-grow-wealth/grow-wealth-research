import { createHmac } from 'node:crypto'
import { check, equal, Problem } from './security.mjs'
import { total } from '../catalog.mjs'
import { kyc } from './kyc.mjs'

export function mode() {
  const env = process.env
  return env.PAYMENT_MODE === 'razorpay_test' &&
    /^rzp_test_[A-Za-z0-9]+$/.test(env.RAZORPAY_KEY_ID || '') &&
    env.RAZORPAY_KEY_SECRET?.trim()
    ? 'razorpay_test'
    : 'off'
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
function requireGateway() {
  check(mode() === 'razorpay_test', 'Checkout is unavailable. Please contact the desk.', 503)
}
const paise = (amount) => Math.round(amount * 100)
const paymentID = (v) => typeof v === 'string' && /^pay_[A-Za-z0-9]+$/.test(v)
const orderID = (v) => typeof v === 'string' && /^order_[A-Za-z0-9]+$/.test(v)
function signature(message, key) {
  return createHmac('sha256', key).update(message).digest('hex')
}
async function request(path, body, extra = {}) {
  requireGateway()
  const auth = Buffer.from(process.env.RAZORPAY_KEY_ID + ':' + process.env.RAZORPAY_KEY_SECRET).toString(
    'base64',
  )
  try {
    const r = await fetch('https://api.razorpay.com/v1/' + path, {
      method: body ? 'POST' : 'GET',
      signal: AbortSignal.timeout(9000),
      redirect: 'error',
      cache: 'no-store',
      headers: { authorization: 'Basic ' + auth, 'content-type': 'application/json', ...extra },
      body: body && JSON.stringify(body),
    })
    if (!r.ok) {
      console.error('Razorpay API', path.split('/')[0], r.status)
      throw Error()
    }
    return await r.json()
  } catch {
    throw new Problem(
      'Razorpay did not confirm the request. Check the order status before retrying.',
      502,
    )
  }
}
export async function createRemote(o) {
  const amount = paise(total(o.base))
  const receipt = o.receiptKey || o.id
  const order = await request('orders', { amount, currency: 'INR', receipt })
  check(
    orderID(order.id) &&
      order.currency === 'INR' &&
      order.amount === amount &&
      (!order.receipt || order.receipt === receipt),
    'Unexpected order response.',
    502,
  )
  return order.id
}
export function validCheckout(o, p) {
  requireGateway()
  check(
    o?.gateway === 'razorpay_test' &&
      orderID(o.ref) &&
      o.ref === p.razorpay_order_id &&
      paymentID(p.razorpay_payment_id) &&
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
  const entity = await request('payments/' + p.razorpay_payment_id)
  check(entity.id === p.razorpay_payment_id, 'Unexpected payment reference.', 409)
  verifyDetails(o, entity)
  return entity
}
export function webhook(raw, sig) {
  // A verified webhook can still reconcile an in-flight order when checkout is paused.
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET
  check(secret?.trim() && equal(signature(raw, secret), sig), 'Invalid webhook signature.', 403)
  const data = JSON.parse(raw)
  if (['refund.processed', 'refund.failed', 'refund.created'].includes(data.event)) {
    const re = data.payload?.refund?.entity
    check(re && paymentID(re.payment_id), 'Missing refund details.')
    return { refund: re }
  }
  if (!['payment.captured', 'order.paid', 'payment.failed', 'payment.authorized'].includes(data.event))
    return null
  const payment = data.payload?.payment?.entity
  if (!payment?.order_id) return null
  check(orderID(payment.order_id), 'Unexpected order reference.')
  return payment
}
export function verifyDetails(o, entity) {
  check(
    o?.test &&
      o.gateway === 'razorpay_test' &&
      orderID(o.ref) &&
      entity?.order_id === o.ref &&
      paymentID(entity.id) &&
      entity.amount === paise(o.amount) &&
      entity.currency === 'INR',
    'The payment does not match the saved order.',
    409,
  )
  if (entity.status === 'failed') return 'Failed'
  if (entity.status === 'authorized') return 'Authorised'
  return entity.status === 'captured' && entity.captured === true ? 'Paid' : 'Pending'
}
export async function orderDetails(o) {
  check(orderID(o.ref), 'The order is still being created.', 409)
  const response = await request('orders/' + o.ref + '/payments')
  check(Array.isArray(response.items), 'Invalid order history.', 502)
  const items = response.items
  for (const entity of items) verifyDetails(o, entity)
  return (
    items.find((x) => x.captured && x.status === 'captured') ||
    items.find((x) => x.status === 'authorized') ||
    items.find((x) => x.status === 'created') ||
    items[0] ||
    null
  )
}
export async function refundDetails(o, create) {
  check(
    paymentID(o.providerPayment) && o.test && o.gateway === 'razorpay_test' && o.invoice,
    'This order cannot be refunded here.',
    409,
  )
  const path = 'payments/' + o.providerPayment + '/refund'
  let re
  if (create) {
    const key = 'gwr-' + o.providerPayment + '-' + (o.refundAttempt || 1)
    re = await request(
      path,
      { amount: paise(o.amount), speed: 'normal', receipt: key },
      { 'X-Refund-Idempotency': key },
    )
  } else {
    check(/^rfnd_[\w]+$/.test(o.refundId || ''), 'Missing refund reference.', 409)
    re = await request(path + 's/' + o.refundId)
  }
  check(re.payment_id === o.providerPayment, 'Refund did not match this payment.', 409)
  return { refund: re }
}
