import test from 'node:test'
import assert from 'node:assert/strict'
import { createHmac, randomBytes } from 'node:crypto'
import { initialData } from '../lib/seed.mjs'
import { day, addTerm, offset, eligible, total } from '../lib/catalog.mjs'
import { apply, notify, snapshot, tick, settle } from '../lib/engine.mjs'
import { prices } from '../lib/server/database.mjs'
import {
  mode,
  createRemote,
  webhook,
  validCheckout,
  approvedForLive,
  verifyDetails,
} from '../lib/server/payments.mjs'
import { validateSheet, parseSheet } from '../lib/prices.mjs'
import { safeEndpoint } from '../lib/server/notifications.mjs'
import { requireSecondFactor, totp } from '../lib/server/security.mjs'
import { Secret } from 'otpauth'
function fixture() {
  const s = initialData(
    {
      id: 'owner',
      role: 'owner',
      active: true,
      name: 'Sanjay Gupta',
      email: 'admin@example.test',
      channels: ['Email'],
      verified: true,
    },
    prices(),
  )
  for (const role of ['analyst', 'caller', 'customer', 'support', 'reviewer', 'finance', 'manager'])
    s.people.push({
      id: role,
      role,
      active: true,
      name: role,
      email: role + '@example.test',
      channels: ['Email'],
    })
  for (const u of s.people) s.sessions[u.id] = { id: u.id, expires: Date.now() + 60000 }
  return s
}
test('fresh database has seven blank-data programmes, zero subscriptions and no seeded users', () => {
  const s = initialData({ id: 'owner' }, prices())
  assert.equal(s.plans.length, 7)
  assert.equal(s.people.length, 1)
  for (const key of ['payments', 'subs', 'calls', 'leads', 'ledger', 'messages', 'complaints', 'audit'])
    assert.deepEqual(s[key], [])
})
test('month-end arithmetic covers leap February, end of year and IST', () => {
  assert.equal(addTerm('2024-01-31', 1), '2024-02-29')
  assert.equal(addTerm('2026-12-01', 1), '2026-12-31')
  assert.equal(day('2026-12-31T18:31Z'), '2027-01-01')
})
test('no fake access even if a test subscription is marked active', () => {
  const sub = { start: day(), end: day(), status: 'Active', test: true }
  assert.equal(eligible(sub), false)
  assert.equal(approvedForLive({ verified: true }, { consent: { verifiedSignature: true } }), false)
  const s = fixture()
  s.calls.push({ audience: ['customer'], status: 'Open', plan: 'cash' })
  s.people.find((x) => x.id === 'customer').kyc = 'Approved'
  s.subs.push({ ...sub, uid: 'customer', plan: 'cash', test: false })
  assert.equal(snapshot(s, 'customer').calls.length, 0)
})
test('price sheet rejects duplicates, unknown plans, invalid amounts and zero-only plans', () => {
  const s = fixture()
  for (const row of [
    ['cash', -1, 1, 1],
    ['none', 1, 1, 1],
    ['cash', 0, 0, 0],
    ['cash', 1200000, 1, 1],
    ['cash', 9, 12.1, 10],
  ])
    assert.throws(() => validateSheet([row], s.plans, 151000))
  const data = parseSheet('id,monthly,quarterly,half_yearly\r\ncash,1,10,0')
  assert.throws(() => validateSheet([...data, ...data], s.plans, 151000))
  assert.equal(validateSheet(data, s.plans, 151000).cash[3], 10)
  assert.equal(total(100), 118)
})
test('guest privacy and staff credentials are never sent to the client', () => {
  const s = fixture()
  Object.assign(s.people[0], { password: 'PRIVATE', lastOtp: 123, reset: { hash: 'PRIVATE' } })
  for (const token of ['', 'customer', 'owner', 'reviewer', 'manager'])
    assert(!JSON.stringify(snapshot(s, token)).includes('PRIVATE'))
  assert.equal(snapshot(s, '').me, null)
})
test('two-factor tokens work once', () => {
  process.env.ADMIN_TOTP_SECRET = new Secret({ size: 20 }).base32
  const u = fixture().people[0],
    code = totp(u.email).generate()
  requireSecondFactor(u, code)
  assert.throws(() => requireSecondFactor(u, code))
})
test('unapproved templates cannot enable real SMS and disabled users are suppressed', () => {
  const s = fixture(),
    u = s.people[0]
  notify(s, u, 'New case', 'One')
  assert.deepEqual(
    s.messages.map((m) => m.channel),
    ['Email', 'Inbox'],
  )
  u.active = false
  notify(s, u, 'Due', 'Two')
  assert.equal(s.messages.length, 2)
})
test('document and research access blocked for non-subscribers', async () => {
  const s = fixture()
  for (const action of [
    'review',
    'kyc',
    'reset',
    'demo',
    'manual',
    'pay',
    'event',
    'call',
    'assign',
    'website',
    'template',
    'ledger',
    'staff',
    'settings',
  ])
    await assert.rejects(apply(s, 'customer', action, { id: 'owner', result: 'Approved' }))
})
test('queue and tick expire old calls and never rewrite completed ones', () => {
  const s = fixture()
  s.calls.push({ status: 'Open', version: 3, valid: offset(-1), history: [] })
  assert(tick(s))
  assert(!tick(s))
  assert.equal(s.calls[0].status, 'Expired')
  assert.equal(s.calls[0].version, 4)
})
test('browser push endpoint registration only accepts supported HTTPS push origins', () => {
  assert.equal(safeEndpoint('https://fcm.googleapis.com/fcm/send/example'), true)
  for (const x of [
    'http://fcm.googleapis.com/x',
    'https://localhost/',
    'https://unrelated.test/fcm',
    'https://fcm.googleapis.com.unrelated.test/',
  ])
    assert.equal(safeEndpoint(x), false)
})
const sign = (txt, key) => createHmac('sha256', key).update(txt).digest('hex')
function configure() {
  Object.assign(process.env, {
    PAYMENT_MODE: 'razorpay_test',
    RAZORPAY_KEY_ID: 'rzp_test_ExampleOnly',
    RAZORPAY_KEY_SECRET: randomBytes(16).toString('hex'),
    RAZORPAY_WEBHOOK_SECRET: randomBytes(16).toString('hex'),
  })
}
const testOrder = () => ({
  ref: 'order_test',
  id: 'ORD-111',
  uid: 'customer',
  base: 100,
  amount: 118,
  label: 'Test',
  gateway: 'razorpay_test',
  test: true,
  status: 'Pending',
})
const example = {
  order_id: 'order_test',
  id: 'pay_test',
  status: 'captured',
  captured: true,
  amount: 11800,
  currency: 'INR',
}
test('non-test credentials and unsupported payment modes fail closed', () => {
  configure()
  process.env.RAZORPAY_KEY_ID = 'rzp_live_InvalidForThisBuild'
  assert.equal(mode(), 'off')
  process.env.PAYMENT_MODE = 'live'
  assert.equal(mode(), 'off')
})
test('Razorpay test adapter derives paise from the saved base amount', async (t) => {
  configure()
  t.mock.method(globalThis, 'fetch', async (url, o) => {
    assert.equal(url, 'https://api.razorpay.com/v1/orders')
    const data = JSON.parse(o.body)
    assert.equal(data.amount, 11800)
    assert.equal(data.currency, 'INR')
    return Response.json({ ...data, id: 'order_test' })
  })
  assert.equal(await createRemote(testOrder()), 'order_test')
})
test('checkout requires valid HMAC bound to provider order and payment', () => {
  configure()
  const p = {
    razorpay_order_id: 'order_test',
    razorpay_payment_id: 'pay_test',
    razorpay_signature: sign('order_test|pay_test', process.env.RAZORPAY_KEY_SECRET),
  }
  validCheckout(testOrder(), p)
  assert.throws(() => validCheckout(testOrder(), { ...p, razorpay_payment_id: 'pay_different' }))
  assert.throws(() => verifyDetails(testOrder(), { ...example, amount: 1 }))
  assert.throws(() => verifyDetails(testOrder(), { ...example, currency: 'USD' }))
  assert.equal(verifyDetails(testOrder(), { ...example, captured: false }), 'Pending')
})
test('raw webhook body verification, duplicate and late events cannot double credit', () => {
  configure()
  const raw = Buffer.from(
    JSON.stringify({ event: 'payment.captured', payload: { payment: { entity: example } } }),
  )
  const sig = sign(raw, process.env.RAZORPAY_WEBHOOK_SECRET)
  assert.throws(() => webhook(Buffer.concat([raw, Buffer.from(' ')]), sig))
  const p = webhook(raw, sig)
  const s = fixture()
  s.payments.push(testOrder())
  assert(settle(s, p))
  assert(!settle(s, p))
  assert(!settle(s, { ...p, status: 'failed' }))
  assert.equal(s.payments[0].status, 'Paid')
  assert.equal(s.subs.length, 0)
  assert.equal(snapshot(s, 'owner').metrics.collections, 0)
})
