import test from 'node:test'
import assert from 'node:assert/strict'
import { createHmac, randomBytes } from 'node:crypto'
import { initialData } from '../lib/seed.mjs'
import { day, addTerm, offset, eligible, total } from '../lib/catalog.mjs'
import { apply, notify, snapshot, tick, settle } from '../lib/engine.mjs'
import { prices } from '../lib/server/database.mjs'
import { password, matches } from '../lib/server/security.mjs'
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
test('passwords keep every character and reject blank or missing values', async () => {
  for (const value of ['', '   ', null, undefined, 123, false]) {
    await assert.rejects(password(value), { status: 400 })
  }
  const phrase = ' ' + 'a'.repeat(256) + '🌻 '
  const stored = await password(phrase)
  assert(await matches(phrase, stored))
  assert(!(await matches(phrase.trim(), stored)))
  assert(!(await matches(phrase.slice(0, 128), stored)))
  assert(!(await matches('', stored)))
})
test('customer sign-up, recovery and login accept short passwords', async () => {
  const s = fixture()
  const email = 'newcustomer@example.test'
  const previous = process.env.AUTH_SECRET
  process.env.AUTH_SECRET = randomBytes(32).toString('hex')
  try {
    const account = await apply(s, '', 'register', {
      name: 'Sample Subscriber',
      phone: '9000000000',
      email,
      agree: true,
      password: 'x',
    })
    await apply(s, account.token, 'logout')
    const session = await apply(s, '', 'login', { email, password: 'x' })
    await apply(s, session.token, 'logout')
    const ctx = { smtp: true }
    await apply(s, '', 'recover', { email }, ctx)
    const code = ctx.mail.text.match(/\b\d{8}\b/)[0]
    await apply(s, '', 'resetPassword', { email, code, password: 'tiny' })
    await assert.rejects(apply(s, '', 'login', { email, password: 'x' }), { status: 401 })
    assert((await apply(s, '', 'login', { email, password: 'tiny' })).token)
  } finally {
    if (previous === undefined) delete process.env.AUTH_SECRET
    else process.env.AUTH_SECRET = previous
  }
})
test('staff password changes accept short and long values and leave an empty optional edit alone', async () => {
  const s = fixture()
  const staff = { name: 'Staff', email: 'new@example.test', role: 'analyst', active: true }
  await apply(s, 'owner', 'staff', { ...staff, password: 'x' })
  const u = s.people.find((p) => p.email === staff.email)
  await apply(s, 'owner', 'staff', { ...staff, id: u.id, password: '' })
  assert(await matches('x', u.password))
  const value = 'l'.repeat(180)
  await apply(s, 'owner', 'staff', { ...staff, id: u.id, password: value })
  assert((await apply(s, '', 'login', { email: staff.email, password: value })).token)
})
test('password change is restricted to the signed-in owner', async () => {
  const s = fixture()
  for (const token of ['', ...Object.keys(s.sessions).filter((k) => k !== 'owner')]) {
    await assert.rejects(apply(s, token, 'changeOwnerPassword', { id: 'owner' }), { status: 403 })
  }
})
test('failed password checks keep the account and its sessions intact', async () => {
  const s = fixture()
  const currentPassword = randomBytes(18).toString('hex')
  const next = randomBytes(18).toString('hex')
  s.people[0].password = await password(currentPassword)
  const original = JSON.stringify(s)
  for (const [old, value, confirm] of [
    ['incorrect password', next, next],
    [currentPassword, next, next + 'x'],
    [currentPassword, '', ''],
    [currentPassword, ' '.repeat(16), ' '.repeat(16)],
    [currentPassword, undefined, undefined],
    [currentPassword, currentPassword, currentPassword],
  ]) {
    await assert.rejects(
      apply(s, 'owner', 'changeOwnerPassword', {
        currentPassword: old,
        newPassword: value,
        confirmPassword: confirm,
      }),
      { status: 400 },
    )
    assert.equal(JSON.stringify(s), original)
  }
})
test('owner password update ends all owner sessions and keeps credentials out of the audit', async () => {
  const s = fixture()
  const currentPassword = randomBytes(18).toString('hex')
  const next = 'x'
  s.people[0].password = await password(currentPassword)
  s.sessions.second = { ...s.sessions.owner }
  const result = await apply(s, 'owner', 'changeOwnerPassword', {
    id: 'customer',
    currentPassword,
    newPassword: next,
    confirmPassword: next,
  })
  assert.equal(result.token, '')
  assert.equal(s.sessions.owner, undefined)
  assert.equal(s.sessions.second, undefined)
  assert.equal(s.sessions.customer.id, 'customer')
  assert.equal(s.people[0].sessionVersion, 1)
  assert(await matches(next, s.people[0].password))
  assert(!(await matches(currentPassword, s.people[0].password)))
  assert.equal(s.audit[0].actor, 'owner')
  for (const secret of [currentPassword, next, s.people[0].password]) {
    assert(!JSON.stringify([s.audit, result]).includes(secret))
  }
})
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
  plan: 'cash',
  months: 1,
  quote: 'a',
  customer: 'Subscriber',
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
  assert.equal(s.subs.length, 1)
  assert(!eligible(s.subs[0]))
  assert.equal(snapshot(s, 'owner').metrics.collections, 0)
})
test('a failed payment and a late capture have distinct effects. A renewal follows the first term', () => {
  configure()
  const s = fixture(),
    o = testOrder()
  s.payments.push(o)
  assert(settle(s, { ...example, status: 'failed', captured: false }))
  assert.equal(o.status, 'Failed')
  assert.equal(s.subs.length, 0)
  assert(!o.invoice)
  assert(settle(s, example))
  const first = s.subs[0]
  const renewal = { ...testOrder(), id: 'ORD-112', ref: 'order_renew' }
  s.payments.push(renewal)
  assert(settle(s, { ...example, order_id: renewal.ref, id: 'pay_renew' }))
  const second = s.subs[0]
  assert.equal(second.start, day(Date.parse(first.end + 'T00:00Z') + 86400000))
  assert.equal(second.end, addTerm(second.start, 1))
  assert(!eligible(first) && !eligible(second))
  assert.equal(snapshot(s, 'owner').metrics.collections, 0)
})
test('refund amount, retry, duplicate and out-of-order events preserve the correct preview', () => {
  const s = fixture(),
    o = testOrder()
  s.payments.push(o)
  settle(s, example)
  const refund = {
    payment_id: example.id,
    id: 'rfnd_first',
    currency: 'INR',
    amount: example.amount,
    status: 'pending',
  }
  assert.throws(() => settle(s, { refund: { ...refund, amount: 1 } }))
  assert(settle(s, { refund }))
  assert(!settle(s, { refund }))
  assert(settle(s, { refund: { ...refund, status: 'failed' } }))
  assert(!settle(s, { refund }))
  assert.equal(s.subs[0].status, 'Active')
  assert(settle(s, { refund: { ...refund, id: 'rfnd_second', status: 'processed' } }))
  assert.equal(s.subs[0].status, 'Cancelled')
  assert(!settle(s, example))
  assert.equal(o.status, 'Refunded')
})
test('follow-up and expiry reminders are deduplicated. Opt-outs and renewed subscriptions stay quiet', async () => {
  const s = fixture()
  s.leads = [
    { id: 'follow', due: offset(-1) + 'T11:00', status: 'Interested', assignee: 'caller' },
    { id: 'no', due: offset(-1) + 'T11:00', status: 'Opted out' },
  ]
  const term = { ...testOrder(), status: 'Active', start: offset(-20), end: offset(3) }
  s.subs = [
    term,
    { ...term, id: 'new', plan: 'pro' },
    { ...term, id: 'next', plan: 'pro', start: offset(4), end: offset(60) },
  ]
  await apply(s, 'owner', 'run')
  const n = s.messages.length
  assert.equal(s.messages.filter((x) => x.channel === 'Inbox').length, 2)
  await apply(s, 'owner', 'run')
  assert.equal(s.messages.length, n)
})
test('payments stay unavailable for the retired mode, missing credentials and held customers', async () => {
  configure()
  process.env.PAYMENT_MODE = 'mock'
  assert.equal(mode(), 'off')
  process.env.PAYMENT_MODE = 'razorpay_test'
  delete process.env.RAZORPAY_KEY_SECRET
  assert.equal(mode(), 'off')
  configure()
  const s = fixture()
  await apply(s, 'customer', 'select', { plan: 'cash', months: 1 })
  const u = s.people.find((x) => x.role === 'customer')
  await apply(s, 'customer', 'consent', { key: u.selection.key, terms: s.config.terms, agree: true })
  u.hold = true
  await assert.rejects(apply(s, 'customer', 'pay', { key: u.selection.key, request: 'once' }))
  assert.equal(s.payments.length, 0)
})
test('a lost checkout callback can be reconciled from the order payments API', async (t) => {
  configure()
  const o = testOrder(),
    s = fixture()
  s.payments.push(o)
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, 'https://api.razorpay.com/v1/orders/order_test/payments')
    assert.equal(options.method, 'GET')
    return Response.json({
      items: [{ ...example, id: 'pay_old', status: 'failed', captured: false }, example],
    })
  })
  const { orderDetails } = await import('../lib/server/payments.mjs')
  const ctx = { entity: await orderDetails(o) }
  await apply(s, 'customer', 'checkOrder', { id: o.id }, ctx)
  assert.equal(o.status, 'Paid')
  assert.equal(s.subs.length, 1)
  const v = s.rev
  await apply(s, 'customer', 'checkOrder', { id: o.id }, ctx)
  assert.equal(s.rev, v)
})
test('webhooks do not require the browser checkout secret and reject a wrong webhook secret', () => {
  configure()
  const raw = Buffer.from(
    JSON.stringify({ event: 'order.paid', payload: { payment: { entity: example } } }),
  )
  delete process.env.RAZORPAY_WEBHOOK_SECRET
  assert.throws(() => webhook(raw, sign(raw, process.env.RAZORPAY_KEY_SECRET)))
  configure()
  const sig = sign(raw, process.env.RAZORPAY_WEBHOOK_SECRET)
  process.env.PAYMENT_MODE = 'off'
  assert.deepEqual(webhook(raw, sig), example)
})
