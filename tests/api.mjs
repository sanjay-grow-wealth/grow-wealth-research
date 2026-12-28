import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import { day } from '../lib/catalog.mjs'
const base = process.env.APP_URL
assert.ok(
  /^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(base) && process.env.GWR_TEST_LOCAL === 'yes',
  'Use a disposable local database and set GWR_TEST_LOCAL=yes.',
)
const url = base + '/api/desk',
  stamp = Date.now(),
  password = 'Test-only-' + stamp
const opt = {
  headers: { origin: base, 'content-type': 'application/json', 'x-gwr': '1' },
  method: 'POST',
}
let steps = 0
function agent() {
  return {
    id: '',
    cookie: '',
    async act(action, input = {}, status = 200) {
      const r = await fetch(url, {
        ...opt,
        headers: { ...opt.headers, cookie: this.cookie },
        body: JSON.stringify({ action, input, actor: this.id }),
      })
      const data = await r.json()
      if (r.status !== status)
        throw Error(action + ' expected ' + status + ' got ' + r.status + ' ' + data.error)
      if (r.headers.has('set-cookie')) this.cookie = r.headers.get('set-cookie').split(';')[0]
      if (data.data) {
        this.id = data.data.me?.id || ''
        this.data = data.data
      }
      steps++
      return data
    },
    async get() {
      const r = await fetch(url, { headers: { cookie: this.cookie } })
      assert.equal(r.status, 200)
      return (this.data = (await r.json()).data)
    },
  }
}
const guest = agent(),
  owner = agent(),
  a = agent(),
  b = agent(),
  caller = agent(),
  manager = agent()
const pub = await guest.get()
assert.equal(pub.me, null)
assert(!pub.people && !pub.leads && !pub.payments)
assert.equal(pub.kycEnabled, false)
assert.equal(pub.paymentMode, 'razorpay_test')
assert.equal(process.env.RAZORPAY_KEY_ID, 'rzp_test_LocalOnly')
assert.match(pub.config.address, /175, Naya Bajar No. 1/)
assert.equal(pub.plans.length >= 7, true)
assert.equal((await fetch(url, { method: 'POST', body: '{}' })).status, 403)
await guest.act('demo', { id: 'owner' }, 401)
await guest.act('login', { email: process.env.ADMIN_EMAIL, password: 'Wrong password here' }, 401)
const credentials = { email: process.env.ADMIN_EMAIL, password: process.env.GWR_TEST_PASSWORD }
await owner.act('login', credentials)
assert.equal(owner.data.me.name, 'Sanjay Gupta')
assert(!JSON.stringify(owner.data).includes('password":'))
await owner.act('reset', {}, 400)
const person = {
  name: 'Sample Subscriber',
  phone: '92' + String(stamp).slice(-8),
  email: 'sample' + stamp + '@example.test',
  agree: true,
  password,
}
const lead = await guest.act('enquiry', { ...person, source: 'Pricing', service: pub.plans[0].name })
assert.match(lead.ref, /^LD-/)
const dup = await guest.act('enquiry', person)
assert.equal(lead.ref, dup.ref)
await guest.act('enquiry', { ...person, company: 'spam' }, 400)
await a.act('register', { ...person, role: 'owner' })
assert.equal(a.data.me.role, 'customer')
assert(!a.data.me.verified)
await a.act('review', { id: a.id, result: 'Approved' }, 403)
await a.act('kyc', { result: 'Approved' }, 403)
await a.act('settings', {}, 400)
await a.act('staff', {}, 400)
await b.act('register', { ...person, email: 'b' + person.email, phone: '93' + person.phone.slice(-8) })
const guestCase = await guest.act('complaint', {
  name: 'Guest Case',
  email: 'case' + stamp + '@example.test',
  title: 'Question',
  text: 'What are the hours?',
  agree: true,
})
const access = { id: guestCase.ref, key: guestCase.caseKey }
await guest.act('trackCase', { ...access, key: 'invalid' }, 403)
await owner.act('reply', { id: guestCase.ref, note: 'Office hours', status: 'In progress' })
assert(!JSON.stringify(owner.data).includes('guestHash'))
assert.equal((await guest.act('trackCase', access)).caseView.thread.at(-1).text, 'Office hours')
await guest.act('trackCase', { ...access, note: 'Thank you' })
const caseID = (await a.act('complaint', { title: 'Access', text: 'Request a callback.', agree: true }))
  .ref
assert(!(await b.get()).complaints.length)
await b.act('reply', { id: caseID, note: 'wrong user' }, 400)
await owner.act('reply', { id: caseID, note: 'Response', status: 'Resolved' })
assert.equal((await a.get()).complaints[0].status, 'Resolved')
let plan = pub.plans[0]
const choose = async () => {
  await a.act('select', { plan: plan.id, months: 1 })
  const q = a.data.me.selection
  await a.act('consent', { key: q.key, terms: pub.config.terms, agree: true })
  return q.key
}
let key = await choose()
await owner.act(
  'prices',
  {
    rows: [
      [plan.id, '4041', '0', '9000'],
      ['invalid', '0', '10', '12'],
    ],
  },
  400,
)
await owner.act('prices', { rows: [[plan.id, plan.prices[1] + 1, 0, 9000]] })
assert.equal((await guest.get()).plans[0].prices[1], plan.prices[1] + 1)
await a.act('pay', { key, request: 'stale', outcome: 'Paid' }, 409)
await owner.act('prices', { rows: [[plan.id, plan.prices[1], plan.prices[3], plan.prices[6]]] })
key = await choose()
const sign = (value, key) => createHmac('sha256', key).update(value).digest('hex')
async function send(event, entity) {
  const body = JSON.stringify({ event, payload: { payment: { entity } } })
  const response = await fetch(base + '/api/razorpay/webhook', {
    ...opt,
    body,
    headers: { ...opt.headers, 'x-razorpay-signature': sign(body, process.env.RAZORPAY_WEBHOOK_SECRET) },
  })
  assert.equal(response.status, 200)
}
await a.act('pay', { key, request: 'a', amount: 1, outcome: 'Paid' })
const first = a.data.payments[0]
assert.equal(first.status, 'Pending')
assert.notEqual(first.amount, 1)
await a.act('resolve', { id: first.id, paid: true }, 400)
await b.act('checkOrder', { id: first.id }, 400)
await a.act('abandon', { id: first.id })
assert.equal(a.data.payments[0].status, 'Cancelled')
const req = { key, request: 'double', outcome: 'Paid' }
const batch = await Promise.all([a.act('pay', req), a.act('pay', req)])
assert.equal(batch[0].ref, batch[1].ref)
const id = batch[0].ref
const order = (await a.get()).payments.find((o) => o.id === id)
assert.equal(a.data.payments.length, 2)
assert.equal(a.data.subs.length, 0)
assert.equal(order.status, 'Pending')
await a.act('resumeOrder', { id })
const payment = 'pay_' + order.ref.slice(6)
const args = {
  id,
  razorpay_order_id: order.ref,
  razorpay_payment_id: payment,
  razorpay_signature: sign(order.ref + '|' + payment, process.env.RAZORPAY_KEY_SECRET),
}
await a.act('verifyOrder', { ...args, razorpay_signature: 'wrong' }, 403)
assert.equal((await a.get()).subs.length, 0)
const entity = {
  id: payment,
  order_id: order.ref,
  status: 'authorized',
  captured: false,
  currency: 'INR',
  amount: Math.round(order.amount * 100),
}
await send('payment.authorized', entity)
assert.equal((await a.get()).payments[0].status, 'Authorised')
assert.equal(a.data.subs.length, 0)
const captured = { ...entity, status: 'captured', captured: true }
await Promise.all([a.act('verifyOrder', args), send('order.paid', captured)])
await send('payment.captured', captured)
await send('payment.failed', { ...entity, status: 'failed' })
assert.equal((await a.get()).payments[0].status, 'Paid')
assert.equal(a.data.subs.length, 1)
assert.equal(a.data.calls.length, 0)
assert.equal(a.data.me.selection, undefined)
assert.match(a.data.payments[0].invoice, /^PRV-/)
assert.equal((await b.get()).payments.length, 0)
assert.equal(b.data.subs.length, 0)
assert(a.data.messages.some((m) => m.text.includes(id)))
assert((await owner.get()).leads.some((l) => l.history.some((h) => h.text.includes(id))))
await a.act('refund', { id, agree: true }, 403)
await a.act('cancel', { id })
await owner.act('refund', { id, agree: true })
assert.equal(owner.data.payments[0].status, 'Refund pending')
await owner.act('checkOrder', { id })
assert.equal((await a.get()).subs[0].status, 'Cancelled')
assert.equal(a.data.payments[0].status, 'Refunded')
assert.equal(owner.data.metrics.collections, 0)
await owner.act('refund', { id, agree: true }, 409)
await send('payment.captured', captured)
assert.equal((await a.get()).subs.length, 1)
await a.act('logout')
await a.act('login', { email: person.email, password: person.password, plan: plan.id, months: 1 })
assert.equal(a.data.me.selection.plan, plan.id)
assert.equal(a.data.payments[0].status, 'Refunded')
const historical = {
  uid: a.id,
  plan: plan.id,
  reference: 'R' + stamp,
  mode: 'NEFT',
  amount: '788.20',
  months: 1,
  start: day(),
  date: day(),
  agree: true,
}
await a.act('reference', historical, 400)
await owner.act('reference', historical)
assert.equal(owner.data.metrics.collections, 0)
assert(owner.data.payments[0].internal)
await owner.act('reference', historical, 409)
assert(!(await a.get()).payments.some((x) => x.internal))
assert.equal(a.data.subs.length, 1)
const staff = async (role) => {
  const p = { role, email: role + stamp + '@example.test', password, name: 'Desk ' + role, active: true }
  await owner.act('staff', p)
  return p
}
const worker = await staff('caller')
await caller.act('login', worker)
await owner.act('assign', { ids: [lead.ref], assignee: caller.id })
await owner.act('lead', {
  id: lead.ref,
  assignee: caller.id,
  status: 'Interested',
  due: day() + 'T09:30',
  note: 'Follow-up',
})
assert.equal((await caller.get()).leads.length, 1)
await caller.act('lead', { id: lead.ref, status: 'Opted out', note: 'Do not call again.' })
await caller.act('lead', { id: lead.ref, status: 'New' }, 400)
await owner.act('staff', { ...worker, id: caller.id, active: false })
assert.equal((await caller.get()).me, null)
await manager.act('login', await staff('manager'))
assert.equal(manager.data.leads.length, 0)
assert.equal(manager.data.payments.length, 0)
await manager.act('plan', { name: 'test' }, 400)
await owner.act('import', { rows: [person, person, { phone: 'xx' }], agree: true })
const payload = {
  plan: plan.id,
  symbol: 'DEMOONLY',
  side: 'Buy',
  entry: 100,
  high: 101,
  stop: 95,
  targets: [105, 110],
  valid: day(),
  disclosure: 'Internal test',
  note: 'Reason for internal example',
  Email: true,
}
await owner.act('call', { ...payload, publish: false })
const c = owner.data.calls[0]
await owner.act('call', { ...payload, version: c.version, id: c.id, publish: true })
assert.equal(owner.data.calls[0].audience.length, 0)
await owner.act('event', { id: c.id, note: 'Target 1', status: 'Target hit', version: 1 }, 400)
await owner.act('event', { id: c.id, note: 'Target 1', status: 'Target hit', version: 2 })
assert.equal(owner.data.calls[0].status, 'Partial')
await owner.act('rationale', { id: c.id, version: 3, status: 'Prepared', note: 'Review complete' })
assert(!(await a.get()).calls.length)
await owner.act('ledger', {
  month: day().slice(0, 7),
  open: 0,
  received: 1,
  closed: 1,
  impersonation: 0,
})
assert.equal((await guest.get()).ledger[0].received, 1)
assert.equal((await fetch(base + '/api/notifications', { method: 'POST' })).status, 401)
assert.equal(
  (
    await fetch(base + '/api/notifications', {
      method: 'POST',
      headers: { authorization: 'Bearer ' + process.env.CRON_SECRET },
    })
  ).status,
  200,
)
assert.equal((await fetch(base + '/api/razorpay/webhook', { ...opt, body: '{}' })).status, 403)
const last = a.cookie
await a.act('logout')
a.cookie = last
assert.equal((await a.get()).me, null)
assert((await owner.get()).audit.length > 20)
console.log(
  steps +
    ' API actions verified including permissions, concurrency, subscriptions, CRM, pricing, research, alerts, cases and audit.',
)
