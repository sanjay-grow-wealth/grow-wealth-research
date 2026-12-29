import { createHmac } from 'node:crypto'
import { check, equal, Problem } from './security.mjs'
import { LIVE, TEST, total, inGateway } from '../catalog.mjs'
import { kyc } from './kyc.mjs'

// The original signing key remains Test-only even during a Live rollout.
export function liveSecretReady(env = process.env) {
  const v = env.RAZORPAY_LIVE_WEBHOOK_SECRET
  return (
    !!v &&
    v.length >= 32 &&
    v === v.trim() &&
    ![env.RAZORPAY_WEBHOOK_SECRET, env.RAZORPAY_KEY_SECRET, env.AUTH_SECRET, env.CRON_SECRET].includes(v)
  )
}
export function checkoutIssue(env = process.env) {
  const m = env.PAYMENT_MODE
  if (m === 'off') return 'Checkout switched off'
  if (m !== LIVE && m !== TEST) return 'Use razorpay_live, razorpay_test or off for PAYMENT_MODE'
  const pattern = m === LIVE ? /^rzp_live_[a-zA-Z0-9]+$/ : /^rzp_test_[a-zA-Z0-9]+$/
  if (!pattern.test(env.RAZORPAY_KEY_ID || '')) return 'RAZORPAY_KEY_ID does not match PAYMENT_MODE'
  if (!env.RAZORPAY_KEY_SECRET?.trim() || env.RAZORPAY_KEY_SECRET !== env.RAZORPAY_KEY_SECRET.trim())
    return 'Check RAZORPAY_KEY_SECRET for missing value or whitespace'
  if (m === LIVE) {
    if (!liveSecretReady(env)) return 'Set a separate RAZORPAY_LIVE_WEBHOOK_SECRET of 32+ characters'
    if (!['0', '18'].includes(env.LIVE_GST_PERCENT)) return 'Confirm LIVE_GST_PERCENT as 0 or 18'
    try {
      const u = new URL(env.APP_URL)
      if (
        u.protocol !== 'https:' ||
        u.username ||
        u.password ||
        u.pathname !== '/' ||
        u.search ||
        u.hash
      )
        return 'Live mode requires an HTTPS APP_URL origin'
    } catch {
      return 'Live mode requires an HTTPS APP_URL origin'
    }
  }
  return ''
}
export function mode() {
  return checkoutIssue() ? 'off' : process.env.PAYMENT_MODE
}
export const taxRate = () => (mode() === LIVE ? Number(process.env.LIVE_GST_PERCENT) : 18)
export const checkoutInfo = () => ({ paymentMode: mode(), gstPercent: taxRate() })

// Approval is a commercial permission for existing clients. Never mutate provider status.
// A future installed provider can impose additional eligibility checks through this boundary.
export function approvedForLive(user, quote) {
  const approval = user?.billing
  if (
    !approval?.by ||
    user.role !== 'customer' ||
    !user.active ||
    user.hold ||
    approval.family !== user.family ||
    approval.phone !== user.phone ||
    (quote && approval.terms !== quote.consent?.terms)
  )
    return false
  const provider = kyc()
  return !provider.available || (user.kyc === 'Approved' && provider.canActivate(user, quote))
}
function requireGateway(o) {
  check(inGateway(o, mode()), 'This order is unavailable in this payment environment.', 409)
}
const paise = (amount) => Math.round(amount * 100)
const paymentID = (v) => typeof v === 'string' && /^pay_[A-Za-z0-9]+$/.test(v)
const orderID = (v) => typeof v === 'string' && /^order_[A-Za-z0-9]+$/.test(v)
function signature(message, key) {
  return createHmac('sha256', key).update(message).digest('hex')
}
async function request(path, body, extra = {}) {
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
  requireGateway(o)
  const amount = paise(total(o.base, o.gstPercent))
  check(
    amount === paise(o.amount) && Number.isSafeInteger(amount) && amount > 0,
    'Check the saved amount.',
    409,
  )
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
  requireGateway(o)
  check(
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
// Determine the source from a verified HMAC only. Never trust a client mode or body field.
// Still reconcile delayed captures after checkout closes or switches environments.
export function signedEvent(raw, sig) {
  const env = process.env
  const live = env.RAZORPAY_LIVE_WEBHOOK_SECRET,
    test = env.RAZORPAY_WEBHOOK_SECRET
  const match = (k) => k?.trim() && equal(signature(raw, k), sig)
  const gateway = liveSecretReady(env) && match(live) ? LIVE : test !== live && match(test) ? TEST : null
  check(gateway, 'Invalid webhook signature.', 403)
  return { gateway, entity: decodeEvent(raw) }
}
export function webhook(raw, sig) {
  return signedEvent(raw, sig).entity
}
function decodeEvent(raw) {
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
    inGateway(o, o?.gateway) &&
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
  requireGateway(o)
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
  requireGateway(o)
  check(paymentID(o.providerPayment) && o.invoice, 'This order cannot be refunded here.', 409)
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
