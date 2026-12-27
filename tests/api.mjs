import assert from 'node:assert/strict'
import { totp } from '../lib/server/security.mjs'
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
assert.equal(pub.paymentMode, 'mock')
assert.match(pub.config.address, /175, Naya Bajar No. 1/)
assert.equal(pub.plans.length >= 7, true)
assert.equal((await fetch(url, { method: 'POST', body: '{}' })).status, 403)
await guest.act('demo', { id: 'owner' }, 401)
await guest.act('login', { email: process.env.ADMIN_EMAIL, otp: '246810' }, 401)
const credentials = { email: process.env.ADMIN_EMAIL, password: process.env.GWR_TEST_PASSWORD }
await owner.act('login', credentials, 401)
await owner.act('login', { ...credentials, otp: totp(credentials.email).generate() })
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
for (const outcome of ['Failed', 'Cancelled', 'Pending']) {
  await a.act('pay', { key, request: outcome, outcome, amount: 1 })
  assert.equal(a.data.payments[0].status, outcome)
  assert.notEqual(a.data.payments[0].amount, 1)
}
const pending = a.data.payments[0].id
await b.act('resolve', { id: pending, paid: true }, 400)
await a.act('resolve', { id: pending, paid: false })
const req = { key, request: 'double', outcome: 'Paid' }
const batch = await Promise.all([a.act('pay', req), a.act('pay', req)])
assert.equal(batch[0].ref, batch[1].ref)
const id = batch[0].ref
assert.equal(a.data.payments.length, 4)
assert.equal(a.data.subs.length, 0)
assert.match(a.data.payments[0].invoice, /^TEST-/)
assert.equal((await b.get()).payments.length, 0)
await a.act('cancel', { id })
await owner.act('refund', { id, agree: true })
assert.equal(owner.data.metrics.collections, 0)
await owner.act('refund', { id, agree: true }, 400)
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
assert.equal((await fetch(base + '/api/razorpay/webhook', { ...opt, body: '{}' })).status, 503)
const last = a.cookie
await a.act('logout')
a.cookie = last
assert.equal((await a.get()).me, null)
assert((await owner.get()).audit.length > 20)
console.log(
  steps +
    ' API actions verified including permissions, concurrency, subscriptions, CRM, pricing, research, alerts, cases and audit.',
)
