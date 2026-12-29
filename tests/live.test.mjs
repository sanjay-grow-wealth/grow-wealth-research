// Local tests only. Random, throwaway secrets. This suite never contacts Razorpay.
import test, { beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { createHmac, randomBytes } from 'node:crypto'
import { LIVE, TEST, total, day } from '../lib/catalog.mjs'
import { apply, snapshot, settle, finishOrder, orderFor } from '../lib/engine.mjs'
import { initialData } from '../lib/seed.mjs'
import {
  mode,
  checkoutIssue,
  signedEvent,
  validCheckout,
  createRemote,
} from '../lib/server/payments.mjs'

const secret = () => randomBytes(32).toString('hex')
const env = process.env
beforeEach(() => {
  Object.assign(env, {
    PAYMENT_MODE: LIVE,
    APP_URL: 'https://desk.example.test',
    KYC_PROVIDER: 'disabled',
    RAZORPAY_KEY_ID: 'rzp_live_FixtureOnly',
    RAZORPAY_KEY_SECRET: secret(),
    RAZORPAY_WEBHOOK_SECRET: secret(),
    RAZORPAY_LIVE_WEBHOOK_SECRET: secret(),
    LIVE_GST_PERCENT: '18',
  })
})
function fixture() {
  const owner = { id: 'owner', role: 'owner', active: true, name: 'Owner' }
  const s = initialData(owner, { cash: { 1: 5100, 3: 25000 } })
  const u = {
    id: 'u',
    name: 'Example',
    role: 'customer',
    active: true,
    family: 'FamilyA',
    phone: '9000000001',
    email: 'subscriber@example.test',
    kyc: 'Not started',
    channels: [],
  }
  s.people.push(u)
  for (const { id } of s.people) s.sessions[id] = { id, expires: Date.now() + 60000 }
  const choose = async () => {
    await apply(s, 'u', 'select', { plan: 'cash', months: 1 })
    const { key, base, gstPercent, gateway } = u.selection
    return { key, gateway, agree: true, terms: s.config.terms, amount: total(base, gstPercent) }
  }
  const order = async () => {
    const q = await choose()
    await apply(s, 'u', 'consent', q)
    const ctx = {}
    await apply(s, 'u', 'pay', { key: q.key, request: secret(), amount: 1 }, ctx)
    const o = s.payments.find((x) => x.id === ctx.newOrder.id)
    finishOrder(s, o.id, 'order_' + s.payments.length)
    return o
  }
  return { s, u, choose, order }
}
const captured = (o) => ({
  id: 'pay_' + o.ref.slice(6),
  order_id: o.ref,
  amount: Math.round(o.amount * 100),
  currency: 'INR',
  captured: true,
  status: 'captured',
})
const sign = (v, k) => createHmac('sha256', k).update(v).digest('hex')

test('Live checkout closes for incomplete or mixed credentials and unconfirmed tax', () => {
  assert.equal(mode(), LIVE)
  for (const override of [
    { PAYMENT_MODE: 'live' },
    { APP_URL: 'http://insecure.example' },
    { RAZORPAY_KEY_ID: 'rzp_test_Fixture' },
    { RAZORPAY_KEY_SECRET: '' },
    { LIVE_GST_PERCENT: '' },
    { LIVE_GST_PERCENT: '3' },
    { RAZORPAY_LIVE_WEBHOOK_SECRET: 'short' },
    { RAZORPAY_LIVE_WEBHOOK_SECRET: env.RAZORPAY_WEBHOOK_SECRET },
    { RAZORPAY_LIVE_WEBHOOK_SECRET: env.RAZORPAY_KEY_SECRET },
  ])
    assert.ok(checkoutIssue({ ...env, ...override }))
})

test('An active customer can pay from signup without a staff action or KYC decision', async () => {
  const { s, u, order } = fixture()
  assert.equal(snapshot(s, 'u').me.canPayLive, true)
  assert.equal(snapshot(s, 'u').kycEnabled, false)
  assert.equal(snapshot(s, 'owner').me.canPayLive, false)
  const o = await order()
  assert.equal(o.consent.approval, undefined)
  assert.equal(o.consent.amount, o.amount)
  assert.equal(s.subs.length, 0)
  s.calls.push(
    { id: 'cash-call', plan: 'cash', status: 'Open', audience: ['u'], history: [] },
    { id: 'other-call', plan: 'other', status: 'Open', audience: ['u'], history: [] },
  )
  assert.equal(snapshot(s, 'u').calls.length, 0)
  assert.equal(settle(s, captured(o), LIVE), true)
  assert.deepEqual(
    snapshot(s, 'u').calls.map((c) => c.id),
    ['cash-call'],
  )
  assert.equal(u.billing, undefined)
  assert.equal(u.kyc, 'Not started')
  u.hold = true
  assert.equal(snapshot(s, 'u').calls.length, 0)
})

test('Former billing flags are ignored. A previously signed pending order can finish only once', async () => {
  const { s, u, order } = fixture()
  u.billing = { at: 'old', terms: 'old', enabled: false }
  assert.equal(snapshot(s, 'u').me.canPayLive, true)
  assert.equal(snapshot(s, 'u').me.billing, undefined)
  for (const actor of ['owner', 'u'])
    await assert.rejects(apply(s, actor, 'billingAccess', { id: u.id, enable: true }), { status: 400 })
  const o = await order()
  o.consent.approval = 'previous'
  await apply(s, 'u', 'resumeOrder', { id: o.id })
  assert.equal(settle(s, captured(o), LIVE), true)
  assert.equal(settle(s, captured(o), LIVE), false)
  assert.equal(s.subs.length, 1)
  assert.equal(u.billing.at, 'old')
})

test('Live checkout requires the customer to agree to the exact current quote and terms', async () => {
  const { s, choose } = fixture()
  const q = await choose()
  const pay = () => apply(s, 'u', 'pay', { key: q.key, request: secret() })
  await assert.rejects(pay(), { status: 409 })
  await assert.rejects(apply(s, 'u', 'consent', { ...q, agree: false }), { status: 400 })
  await assert.rejects(apply(s, 'u', 'consent', { ...q, amount: 1 }), { status: 409 })
  await apply(s, 'u', 'consent', q)
  s.config.terms = 'changed'
  await assert.rejects(pay(), { status: 409 })
  assert.equal(s.payments.length, 0)
})

test('Account suspension and global pause still prevent checkout and payment resumption', async () => {
  const { s, u, choose, order } = fixture()
  const q = await choose()
  u.hold = true
  assert.equal(snapshot(s, 'u').me.canPayLive, false)
  await assert.rejects(apply(s, 'u', 'consent', q), { status: 403 })
  u.hold = false
  await apply(s, 'u', 'consent', q)
  u.hold = true
  await assert.rejects(apply(s, 'u', 'pay', { key: q.key, request: secret() }), { status: 409 })
  u.hold = false
  const o = await order()
  const resume = () => apply(s, 'u', 'resumeOrder', { id: o.id })
  s.config.pause = true
  await assert.rejects(resume())
  s.config.pause = false
  u.hold = true
  await assert.rejects(resume(), { status: 409 })
  assert.equal(s.subs.length, 0)
})

test('An uninstalled identity provider cannot be mistaken for disabled verification', async () => {
  const { s } = fixture()
  env.KYC_PROVIDER = 'uninstalled'
  assert.throws(() => snapshot(s, 'u'), { status: 503 })
})

test('Only a matching raw-body signature and saved gateway can settle an order, including during a pause', async () => {
  const { s, order } = fixture()
  const o = await order(),
    payment = captured(o)
  const raw = Buffer.from(
    JSON.stringify({ event: 'payment.captured', payload: { payment: { entity: payment } } }),
  )
  const liveSig = sign(raw, env.RAZORPAY_LIVE_WEBHOOK_SECRET)
  assert.throws(() => signedEvent(Buffer.concat([raw, Buffer.from(' ')]), liveSig), { status: 403 })
  const sandbox = signedEvent(raw, sign(raw, env.RAZORPAY_WEBHOOK_SECRET))
  assert.equal(sandbox.gateway, TEST)
  assert.equal(settle(s, sandbox.entity, sandbox.gateway), false)
  assert.equal(s.subs.length, 0)
  env.PAYMENT_MODE = 'off'
  const live = signedEvent(raw, liveSig)
  assert.equal(live.gateway, LIVE)
  assert.equal(settle(s, live.entity, live.gateway), true)
  assert.equal(settle(s, live.entity, live.gateway), false)
  assert.equal(s.subs.length, 1)
  assert.match(o.invoice, /^RCPT-/)
  assert.equal(snapshot(s, 'owner').metrics.collections, 6018)
})

test('Server price is binding. Reject wrong order, amount, currency and signature. Authorisation grants nothing', async (t) => {
  const { s, order } = fixture()
  const o = await order(),
    payment = captured(o)
  assert.equal(o.amount, 6018)
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    assert.equal(url, 'https://api.razorpay.com/v1/orders')
    const sent = JSON.parse(init.body)
    assert.equal(sent.currency, 'INR')
    assert.equal(sent.amount, 601800)
    return Response.json({ ...sent, id: 'order_456' })
  })
  assert.equal(await createRemote(o), 'order_456')
  const p = {
    razorpay_order_id: o.ref,
    razorpay_payment_id: payment.id,
    razorpay_signature: sign(o.ref + '|' + payment.id, env.RAZORPAY_KEY_SECRET),
  }
  validCheckout(o, p)
  assert.throws(() => validCheckout(o, { ...p, razorpay_signature: 'wrong' }), { status: 403 })
  assert.throws(() => validCheckout(o, { ...p, razorpay_order_id: 'order_wrong' }), { status: 403 })
  for (const change of [{ currency: 'USD' }, { amount: 1 }])
    assert.throws(() => settle(s, { ...payment, ...change }, LIVE), { status: 409 })
  settle(s, { ...payment, status: 'authorized', captured: false }, LIVE)
  assert.equal(o.status, 'Authorised')
  assert.equal(s.subs.length, 0)
  settle(s, payment, LIVE)
  settle(s, { ...payment, status: 'failed', captured: false }, LIVE)
  assert.equal(o.status, 'Paid')
  assert.equal(s.subs.length, 1)
})

test('Late captures after cancellation, suspension or a terms change are recorded for review', async () => {
  for (const reason of ['cancel', 'terms', 'hold']) {
    const { s, u, order } = fixture()
    const o = await order(),
      payment = captured(o)
    if (reason === 'cancel') {
      await apply(s, 'u', 'abandon', { id: o.id })
      settle(s, { ...payment, captured: false, status: 'authorized' }, LIVE)
    }
    if (reason === 'terms') s.config.terms = 'changed'
    if (reason === 'hold') u.hold = true
    settle(s, payment, LIVE)
    assert.equal(o.status, 'Review required')
    assert.match(o.invoice, /^RCPT-/)
    assert.equal(s.subs.length, 0)
    assert.equal(orderFor(s, 'owner', 'refund', { id: o.id, agree: true }).id, o.id)
  }
})
test('Full refund cancels exactly one term. Duplicate events cannot reactivate it', async () => {
  const { s, order } = fixture()
  const o = await order(),
    p = captured(o)
  const refund = {
    id: 'rfnd_1',
    payment_id: p.id,
    amount: p.amount,
    status: 'processed',
    currency: 'INR',
  }
  assert.throws(() => settle(s, { refund }, LIVE), { status: 503 })
  settle(s, p, LIVE)
  assert.equal(settle(s, { refund }, TEST), false)
  assert.throws(() => settle(s, { refund: { ...refund, amount: 1 } }, LIVE), { status: 409 })
  assert.equal(settle(s, { refund }, LIVE), true)
  assert.equal(settle(s, { refund }, LIVE), false)
  assert.equal(settle(s, p, LIVE), false)
  assert.equal(s.subs[0].status, 'Cancelled')
  assert.equal(snapshot(s, 'owner').metrics.collections, 0)
})
test('Preview terms cannot extend a live subscription or count as receipts. Renewals do not overlap', async () => {
  const { s, order } = fixture()
  env.LIVE_GST_PERCENT = '0'
  s.subs.push({
    uid: 'u',
    plan: 'cash',
    gateway: TEST,
    test: true,
    status: 'Active',
    start: day(),
    end: '2099-12-31',
  })
  s.payments.push({ id: 'DEMO', uid: 'u', gateway: TEST, test: true, invoice: 'PRV-1', amount: 12345 })
  const o = await order()
  assert.equal(o.amount, 5100)
  settle(s, captured(o), LIVE)
  assert.equal(s.subs[0].start, day())
  const renew = await order()
  settle(s, captured(renew), LIVE)
  const mine = snapshot(s, 'u')
  assert.equal(mine.subs.length, 2)
  assert.equal(mine.payments.length, 2)
  assert.ok(mine.subs[0].start > mine.subs[1].end)
  assert.equal(snapshot(s, 'owner').metrics.collections, 10200)
})
test('Shared family fee limit counts another member’s open order and excludes preview charges', async () => {
  const { s, order } = fixture()
  s.config.limit = 10000
  s.payments.push({
    uid: 'another',
    id: 'SECOND',
    family: ' familya ',
    gateway: LIVE,
    test: false,
    base: 5000,
    status: 'Pending',
  })
  await assert.rejects(order(), /family fee limit/)
  s.payments[0].test = true
  s.payments[0].gateway = TEST
  assert.equal((await order()).base, 5100)
})

test('Returning to preview hides live receipts. Direct checkout survives a family update', async () => {
  const { s, u, order } = fixture()
  const o = await order()
  settle(s, captured(o), LIVE)
  env.PAYMENT_MODE = TEST
  env.RAZORPAY_KEY_ID = 'rzp_test_Fixture'
  assert.equal(snapshot(s, 'u').payments.length, 0)
  assert.equal(snapshot(s, 'u').subs.length, 0)
  assert.throws(() => orderFor(s, 'u', 'checkOrder', { id: o.id }), { status: 403 })
  env.PAYMENT_MODE = LIVE
  env.RAZORPAY_KEY_ID = 'rzp_live_FixtureOnly'
  assert.equal(snapshot(s, 'u').payments.length, 1)
  await apply(s, 'owner', 'member', { id: u.id, family: 'Updated' })
  assert.equal(snapshot(s, 'u').me.canPayLive, true)
  const next = await order()
  assert.equal(next.family, 'Updated')
})
