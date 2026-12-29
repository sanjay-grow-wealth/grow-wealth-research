import { randomInt } from 'node:crypto'
import { check, Problem, random, proof, digest, matches, password, equal } from './server/security.mjs'
import {
  mode,
  verifyDetails,
  approvedForLive,
  checkoutInfo,
  taxRate,
  liveSecretReady,
} from './server/payments.mjs'
import { kyc } from './server/kyc.mjs'
import { validateSheet } from './prices.mjs'
import {
  statuses,
  permission,
  day,
  addTerm,
  total,
  eligible,
  currentTerm,
  inGateway,
  LIVE,
  TEST,
  offset,
} from './catalog.mjs'
const now = () => new Date().toISOString()
const txt = (v, max = 160) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
const seq = (s, code) => code + '-' + ++s.serial
const byId = (items, id) => {
  const item = items.find((x) => x.id === id)
  check(item, 'This record is unavailable. Please refresh.')
  return item
}
const email = (v) => txt(v).toLowerCase()
const phone = (v) =>
  txt(v)
    .replace(/[^0-9]/g, '')
    .replace(/^91(?=\d{10}$)/, '')
function contact(p) {
  const data = { name: txt(p.name, 70), phone: phone(p.phone), email: email(p.email) }
  check(
    data.name.length >= 2 && /^[6-9]\d{9}$/.test(data.phone),
    'Enter a name and a valid 10-digit Indian mobile number.',
  )
  check(!data.email || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email), 'Enter a valid email.')
  return data
}
export function userOf(s, token) {
  const t = s.sessions[token]
  return t && t.expires > Date.now() ? s.people.find((x) => x.id === t.id && x.active) : undefined
}
function cleanPerson({ password, reset, lastOtp, sessionVersion, ...x }) {
  return x
}
function record(s, me, action, detail) {
  s.audit.unshift({
    by: me?.name || 'Website visitor',
    actor: me?.id || null,
    action,
    detail: txt(String(detail), 550),
    at: now(),
  })
}
function canSee(s, u, c) {
  return (
    mode() !== TEST &&
    approvedForLive(u) &&
    c.status !== 'Draft' &&
    c.audience.includes(u.id) &&
    !u.hold &&
    s.subs.some(
      (x) =>
        x.uid === u.id &&
        inGateway(x, LIVE) &&
        eligible(x) &&
        (x.plan === 'all' || x.plan === c.plan || c.plan === 'all'),
    )
  )
}
// Aggregate before sending reports so management never receives customer case files or individual leads.
function reportBreakdown(s) {
  const rows = new Map()
  const add = (event, t, service, person, state, amount = 0) => {
    const at = day(t)
    const key = JSON.stringify([event, at, service, person, state])
    const row = rows.get(key) || { event, at, service, person, state, count: 0, amount: 0 }
    row.count++
    row.amount = +(row.amount + amount).toFixed(2)
    rows.set(key, row)
  }
  const names = new Map(s.people.map((p) => [p.id, p.name]))
  const services = new Map(s.plans.map((p) => [p.id, p.name]))
  for (const x of s.leads) {
    add('Enquiries', x.at, x.service, names.get(x.assignee) || 'Unassigned', x.status)
    for (const h of x.history.filter((h) => h.by !== 'Enquiry'))
      add('CRM interactions', h.at, x.service, h.by, h.status || 'Activity')
  }
  for (const c of s.calls) {
    add('Calls', c.at, services.get(c.plan), c.author, c.status)
    if (c.status !== 'Draft') add('Rationale', c.at, services.get(c.plan), c.author, c.filing)
  }
  for (const p of s.payments.filter((x) => inGateway(x, LIVE))) {
    add('Orders', p.paidAt || p.at, p.label, 'Finance', p.status, p.invoice ? p.amount : 0)
    if (p.refundedAt) add('Refunds', p.refundedAt, p.label, 'Finance', 'Refunded', -p.refund)
  }
  return [...rows.values()].sort((a, b) => b.at.localeCompare(a.at))
}
export function snapshot(s, token) {
  const u = userOf(s, token),
    r = u?.role
  const pub = {
    rev: s.rev,
    ...checkoutInfo(),
    kycEnabled: kyc().available,
    config: s.config,
    plans: s.plans.filter((x) => x.active || (r && r !== 'customer')),
    ledger: s.ledger,
    me: u
      ? { ...cleanPerson(u), canPayLive: approvedForLive(u, { consent: { terms: s.config.terms } }) }
      : null,
  }
  if (!r) return pub
  const visible = (record) => pub.paymentMode === 'off' || inGateway(record, pub.paymentMode)
  if (r === 'customer')
    return {
      ...pub,
      subs: s.subs.filter((x) => x.uid === u.id && visible(x)),
      payments: s.payments.filter((x) => x.uid === u.id && !x.internal && visible(x)),
      complaints: s.complaints.filter((x) => x.uid === u.id),
      calls: s.calls
        .filter((c) => canSee(s, u, c))
        .map(({ audience, filingNote, filedAt, ...c }) => ({
          ...c,
          history: c.history.filter((h) => !h.text.startsWith('Rationale ') && !h.text.startsWith('{')),
        })),
      messages: s.messages.filter(
        (x) =>
          x.uid === u.id &&
          x.channel === 'Inbox' &&
          x.status === 'Delivered' &&
          (!x.call || s.calls.some((c) => c.id === x.call && canSee(s, u, c))),
      ),
    }
  const allowed = (x) => permission[r].includes(x)
  const broad = allowed('customers') || allowed('kyc')
  const out = {
    ...pub,
    ...(r === 'owner'
      ? {
          webhookConfigured:
            process.env.PAYMENT_MODE === LIVE
              ? liveSecretReady()
              : !!process.env.RAZORPAY_WEBHOOK_SECRET?.trim(),
        }
      : {}),
    people: s.people
      .filter(
        (p) =>
          (broad && p.role === 'customer') ||
          allowed('team') ||
          p.id === u.id ||
          (p.role === 'caller' && allowed('leads')) ||
          (p.role === 'customer' && allowed('messages')),
      )
      .map((p) =>
        allowed('team') || (broad && p.role === 'customer')
          ? r === 'finance'
            ? {
                id: p.id,
                name: p.name,
                role: p.role,
                active: p.active,
                phone: p.phone,
                email: p.email,
                created: p.created,
                kyc: p.kyc,
                hold: p.hold,
                selection: p.selection,
              }
            : cleanPerson(p)
          : { id: p.id, name: p.name, role: p.role, active: p.active },
      ),
    inbox: s.messages.filter((m) => m.uid === u.id && m.channel === 'Inbox' && !m.call).slice(0, 15),
    leads: allowed('leads') ? s.leads.filter((x) => r !== 'caller' || x.assignee === u.id) : [],
    calls: allowed('calls') ? s.calls : [],
    subs: broad ? s.subs : [],
    payments: allowed('payments') ? s.payments : [],
    complaints: allowed('complaints') ? s.complaints.map(({ guestHash, ...item }) => item) : [],
    messages: allowed('messages') ? s.messages : [],
    templates:
      allowed('templates') || r === 'analyst'
        ? s.templates.filter((t) => t.event !== 'Checkout test')
        : [],
    audit: allowed('audit') ? s.audit : [],
  }
  const count = (arr, key) =>
    arr.reduce((o, x) => {
      o[x[key]] = (o[x[key]] || 0) + 1
      return o
    }, Object.create(null))
  if (allowed('reports'))
    out.metrics = {
      breakdown: reportBreakdown(s),
      leads: count(s.leads, 'status'),
      calls: count(s.calls, 'status'),
      analysts: count(
        s.calls.filter((c) => c.status !== 'Draft'),
        'author',
      ),
      filings: count(
        s.calls.filter((c) => c.status !== 'Draft'),
        'filing',
      ),
      sources: count(s.leads, 'source'),
      subscribers: count(
        s.subs.filter((x) => inGateway(x, LIVE)),
        'status',
      ),
      messages: count(s.messages, 'status'),
      collections: s.payments
        .filter((x) => inGateway(x, LIVE))
        .reduce((sum, x) => sum + (x.invoice ? x.amount - (x.refund || 0) : 0), 0),
      converted: s.leads.filter((x) => x.status === 'Converted').length,
      overdue: s.leads.filter(
        (x) => x.due && x.due < new Date(Date.now() + 19800000).toISOString().slice(0, 16),
      ).length,
      kyc: count(
        s.people.filter((p) => p.role === 'customer'),
        'kyc',
      ),
      plans: count(
        s.subs.filter((x) => inGateway(x, LIVE) && eligible(x)),
        'label',
      ),
      agents: count(
        s.leads.filter((x) => x.assignee),
        'assignee',
      ),
    }
  return out
}
function lead(s, p, source) {
  const data = contact(p)
  check(
    !s.leads.some((l) => l.phone === data.phone && l.status === 'Opted out'),
    'This number opted out. Please use the support form.',
  )
  const existing = s.leads.find(
    (l) =>
      l.phone === data.phone &&
      l.email === data.email &&
      l.name.toLowerCase() === data.name.toLowerCase() &&
      l.status !== 'Converted',
  )
  const entry = {
    by: 'Enquiry',
    text: source + ' · ' + txt(p.service) + ' ' + txt(p.note, 600),
    at: now(),
  }
  if (existing) {
    existing.history.unshift(entry)
    return existing
  }
  const l = {
    ...data,
    id: seq(s, 'LD'),
    source,
    city: txt(p.city),
    assignee: '',
    campaign: txt(p.campaign, 80),
    permissionAt: now(),
    status: 'New',
    due: '',
    history: [entry],
    at: now(),
    service: txt(p.service) || 'General enquiry',
  }
  s.leads.unshift(l)
  return l
}
function price(s, plan, months) {
  const item = byId(s.plans, plan)
  const base = item.prices[months]
  check(
    !s.config.pause && item.active && [1, 3, 6].includes(+months) && Number.isFinite(base) && base > 0,
    'Plan unavailable. Please choose a current plan.',
  )
  return { plan, months: +months, base, gateway: mode(), gstPercent: taxRate() }
}
export function notify(s, u, event, text, channels = ['Inbox', 'Email', 'Push']) {
  if (!u?.active) return
  for (const channel of channels) {
    const template = s.templates.find((t) => t.event === event)
    if (channel !== 'Inbox' && template && template[channel.toLowerCase()] === false) continue
    if (channel === 'Email' && (!u.verified || !u.channels?.includes('Email'))) continue
    if (channel === 'Push' && !u.push) continue
    s.messages.unshift({
      uid: u.id,
      id: seq(s, 'MSG'),
      event,
      subject: template?.subject || 'Grow Wealth Research • ' + event,
      text: template ? template.text.replaceAll('{note}', () => text) : text,
      channel,
      at: now(),
      status: channel === 'Inbox' ? 'Delivered' : 'Queued',
      attempts: 0,
    })
  }
}
function activity(s, o, message) {
  const u = byId(s.people, o.uid)
  notify(s, u, 'Payment update', o.label + ' · ' + o.id + ' · ' + message)
  notify(
    s,
    s.people.find((x) => x.role === 'owner'),
    'Payment update',
    o.customer + ' · ' + o.id + ' · ' + message,
    ['Inbox'],
  )
  const l = s.leads.find((x) => x.phone === u.phone && x.email === u.email && x.status !== 'Opted out')
  if (l) {
    if (inGateway(o, LIVE) && o.status === 'Paid') {
      l.status = 'Converted'
      l.due = ''
    }
    l.history.unshift({ by: 'Checkout', at: now(), text: o.id + ' · ' + o.label + ' · ' + message })
  }
}
// Called under the existing metadata row lock. Count open reservations as well as
// paid fees across the family, excluding GST, fully refunded orders and previews.
function withinLimit(s, user, order) {
  const family = (f) =>
    String(f || '')
      .trim()
      .toUpperCase()
  const group = family(user.family)
  const members = new Set(
    s.people.filter((u) => u.role === 'customer' && family(u.family) === group).map((u) => u.id),
  )
  const since = offset(-365)
  let charged = 0
  for (const x of s.payments) {
    if (!inGateway(x, LIVE) || x.id === order.id || x.status === 'Refunded') continue
    if (!members.has(x.uid) && family(x.family) !== group) continue
    if (x.invoice ? day(x.paidAt) >= since : ['Pending', 'Creating', 'Authorised'].includes(x.status))
      charged += x.base
  }
  return charged + order.base <= s.config.limit
}
function checkRelease(s, user, order) {
  check(
    approvedForLive(user, order) &&
      order.consent?.terms === s.config.terms &&
      order.consent?.approval === user.billing.at,
    'Contact the desk to complete enrolment for these terms.',
    403,
  )
  check(
    withinLimit(s, user, order),
    'This order would exceed the annual family fee limit. Contact the desk.',
    409,
  )
}
function confirmPayment(s, o, entity) {
  const u = byId(s.people, o.uid)
  // Record real funds even if a late capture now needs a review and refund.
  const review =
    !o.test &&
    (o.status === 'Cancelled' ||
      o.cancelledBeforeCapture ||
      !approvedForLive(u, o) ||
      o.consent?.approval !== u.billing.at ||
      o.consent?.terms !== s.config.terms ||
      !withinLimit(s, u, o) ||
      s.payments.some(
        (p) => p !== o && inGateway(p, LIVE) && p.uid === o.uid && p.quote === o.quote && p.invoice,
      ))
  o.status = review ? 'Review required' : 'Paid'
  o.paidAt = now()
  o.invoice = (o.test ? 'PRV-' : 'RCPT-') + seq(s, s.config.prefix)
  o.mode = 'Razorpay' + (entity.method ? ' · ' + txt(entity.method, 25).toUpperCase() : '')
  if (review) {
    o.needsReview = true
    activity(
      s,
      o,
      'Payment received after the order or enrolment changed. Access withheld for review. Contact the desk with this receipt and do not pay again.',
    )
    return
  }
  const previous = s.subs
    .filter(
      (x) =>
        x.uid === u.id &&
        (o.test ? x.test === true : inGateway(x, LIVE)) &&
        x.plan === o.plan &&
        x.status === 'Active' &&
        x.end >= day(),
    )
    .map((x) => x.end)
    .sort()
    .at(-1)
  const start = previous ? day(Date.parse(previous + 'T00:00Z') + 86400000) : day()
  const sub = {
    id: seq(s, 'SUB'),
    uid: u.id,
    order: o.id,
    plan: o.plan,
    label: o.label,
    start,
    end: addTerm(start, o.months),
    status: 'Active',
    test: o.test,
    gateway: o.gateway,
    created: now(),
  }
  s.subs.unshift(sub)
  if (u.selection?.key === o.quote) delete u.selection
  activity(
    s,
    o,
    !o.test
      ? 'Payment received. Subscription valid from ' +
          start +
          ' to ' +
          sub.end +
          '. Your receipt is in Payments.'
      : 'Preview confirmed for ' +
          start +
          ' to ' +
          sub.end +
          '. Your receipt is in Payments. No money moved. Live research stays closed.',
  )
}
function settleRefund(s, re, gateway) {
  const o = s.payments.find((x) => x.providerPayment === re.payment_id && inGateway(x, gateway))
  if (
    !o &&
    gateway === LIVE &&
    s.payments.some(
      (x) =>
        inGateway(x, LIVE) &&
        x.ref &&
        !x.invoice &&
        Math.round(x.amount * 100) === re.amount &&
        ['Pending', 'Authorised', 'Cancelled', 'Failed'].includes(x.status),
    )
  )
    throw new Problem('Awaiting payment reconciliation. Retry the refund notification.', 503)
  if (!o) return false
  check(o.invoice, 'Payment confirmation is pending. Retry later.', 503)
  check(
    /^rfnd_[A-Za-z0-9]+$/.test(re.id) &&
      re.currency === 'INR' &&
      re.amount === Math.round(o.amount * 100),
    'Only matching full refunds are supported. Review this order with the desk.',
    409,
  )
  if (o.status === 'Refunded' || o.failedRefunds?.includes(re.id)) return false
  const status = { processed: 'Refunded', failed: 'Refund failed', pending: 'Refund pending' }[re.status]
  if (!status || (o.refundId === re.id && o.status === status)) return false
  if (o.refundId && o.refundId !== re.id && status !== 'Refunded') return false
  o.status = status
  o.refundId = re.id
  if (status === 'Refunded') {
    o.refund = o.amount
    o.refundedAt = now()
    const sub = s.subs.find((x) => x.order === o.id && x.test === o.test)
    if (sub) sub.status = 'Cancelled'
  }
  if (status === 'Refund failed') {
    o.failedRefunds = [...(o.failedRefunds || []), re.id]
    delete o.refundId
    o.refundAttempt = (o.refundAttempt || 1) + 1
  }
  activity(s, o, (o.test ? 'Sandbox · ' : '') + status + '.')
  record(s, { name: 'Razorpay' }, status, o.id)
  s.rev++
  return true
}
export function settle(s, entity, gateway = TEST) {
  if (entity?.refund) return settleRefund(s, entity.refund, gateway)
  if (!entity?.order_id) return false
  const o = s.payments.find((x) => x.ref === entity.order_id && inGateway(x, gateway))
  if (!o) return false
  const outcome = verifyDetails(o, entity)
  if (o.invoice || outcome === 'Pending' || (o.status === outcome && o.providerPayment === entity.id))
    return false
  if (
    outcome === 'Failed' &&
    (o.status === 'Cancelled' || (o.status === 'Authorised' && o.providerPayment !== entity.id))
  )
    return false
  check(
    !s.payments.some((x) => x !== o && inGateway(x, gateway) && x.providerPayment === entity.id),
    'Duplicate payment reference.',
    409,
  )
  o.providerPayment = entity.id
  if (o.status === 'Cancelled' && outcome === 'Authorised') o.cancelledBeforeCapture = true
  if (outcome === 'Paid') confirmPayment(s, o, entity)
  else o.status = outcome
  if (outcome === 'Failed')
    activity(s, o, 'Payment failed. No plan was activated. You can retry in Payments.')
  record(s, { name: 'Razorpay' }, 'Payment verified', o.id + ' · ' + o.status)
  s.rev++
  return true
}

// Authorize twice, before calling the gateway and again before committing its result.
export function orderFor(s, token, a, p, completed = false) {
  const u = userOf(s, token)
  const o = byId(s.payments, p.id)
  const finance = ['owner', 'finance'].includes(u?.role)
  check(
    inGateway(o, mode()) &&
      (a === 'refund'
        ? finance
        : (a === 'checkOrder' && finance) || (u?.role === 'customer' && u.id === o.uid)),
    'Order unavailable.',
    403,
  )
  if (a === 'refund' && !completed)
    check(
      p.agree === true &&
        o.invoice &&
        ['Paid', 'Refund requested', 'Refund failed', 'Review required'].includes(o.status),
      'Review the current payment status.',
      409,
    )
  return o
}
export function finishOrder(s, id, remote) {
  const o = byId(s.payments, id)
  if (o.status !== 'Creating') return
  if (remote) {
    check(
      !s.payments.some((x) => inGateway(x, o.gateway) && x.ref === remote),
      'Duplicate order reference.',
      409,
    )
    o.ref = remote
    o.status = 'Pending'
  } else o.status = 'Failed'
  s.rev++
}

function queue(s, u, event, data, call, channels = ['SMS', 'Email']) {
  const t = s.templates.find((t) => t.event === event)
  for (const channel of channels) {
    if (!t[channel.toLowerCase()] || !u.channels.includes(channel)) continue
    const key = [data.key, u.id, channel, event].join('.')
    if (s.messages.some((m) => m.key === key)) continue
    const id = seq(s, 'MSG')
    const context = {
      ...call,
      ...data,
      entry: call ? call.entry + '–' + call.high : '',
      targets: call?.targets?.join(', '),
    }
    const fill = (v) => v.replace(/\{(\w+)\}/g, (_, k) => String(context[k] ?? ''))
    s.messages.unshift({
      id,
      uid: u.id,
      channel,
      call: call?.id,
      version: call?.version,
      key,
      event,
      at: now(),
      status: 'Queued',
      ref: '',
      text: fill(t.text),
      subject: channel === 'Email' ? fill(t.subject) : t.dlt,
      attempts: 0,
    })
  }
}
function canNotify(s, c, u) {
  return (
    approvedForLive(u) &&
    s.subs.some(
      (sub) =>
        sub.uid === u.id && inGateway(sub, LIVE) && eligible(sub, c.plan === 'all' ? undefined : c.plan),
    )
  )
}
function broadcast(s, c, event, note) {
  check(!s.config.pause, 'Research publishing is currently paused.')
  // The preview deployment may share the live database. Never address test publications to paying clients.
  if (event === 'New call' && mode() !== LIVE) {
    c.audience = []
    return
  }
  if (mode() !== LIVE && c.audience.length)
    throw new Problem('Use the live desk for subscriber updates.', 409)
  if (event === 'New call')
    c.audience = s.people.filter((u) => u.role === 'customer' && canNotify(s, c, u)).map((u) => u.id)
  for (const id of new Set(c.audience)) {
    const u = byId(s.people, id)
    if (canNotify(s, c, u)) {
      // Show the update only in the authenticated dashboard, checked again on every read.
      s.messages.unshift({
        uid: u.id,
        id: seq(s, 'MSG'),
        channel: 'Inbox',
        event,
        call: c.id,
        version: c.version,
        subject: 'Research update',
        text: 'A research update is available in My desk.',
        at: now(),
        status: 'Delivered',
        attempts: 0,
      })
    }
  }
}
const live = (c) => ['Open', 'Partial'].includes(c.status)
export function tick(s) {
  let changed = false
  for (const o of s.payments)
    if (o.status === 'Creating' && Date.now() - Date.parse(o.at) > 60000) {
      o.status = 'Failed'
      changed = true
    }
  for (const sub of s.subs)
    if (sub.status === 'Active' && sub.end < day()) {
      sub.status = 'Expired'
      changed = true
      record(s, null, 'Expired subscription', sub.id)
    }
  for (const call of s.calls)
    if (live(call) && call.valid < day()) {
      call.status = 'Expired'
      call.version++
      call.history.unshift({ at: now(), by: 'Scheduler', status: 'Expired', text: 'Validity ended' })
      changed = true
    }
  if (changed) s.rev++
  return changed
}
function dueLead(l) {
  const current = new Date(Date.now() + 19800000).toISOString().slice(0, 16)
  return (
    l.due &&
    l.due <= current &&
    l.reminded !== day() &&
    !['Opted out', 'Converted', 'Not interested'].includes(l.status)
  )
}
function renewalDue(s, sub) {
  if ((mode() === LIVE && sub.test) || (mode() === TEST && !sub.test)) return false
  return (
    currentTerm(sub) &&
    sub.end <= offset(7) &&
    !sub.reminded &&
    !s.subs.some(
      (x) =>
        x.uid === sub.uid &&
        x.plan === sub.plan &&
        x.test === sub.test &&
        x.status === 'Active' &&
        x.start > sub.end,
    )
  )
}
export function remindersDue(s) {
  return s.leads.some(dueLead) || s.subs.some((sub) => renewalDue(s, sub))
}
export async function apply(s, token, a, p = {}, ctx = {}) {
  let me = userOf(s, token),
    r = me?.role,
    msg = 'Changes saved.',
    newToken = token,
    ref = '',
    detail = txt(p.id)
  const allow = (...rs) => check(r === 'owner' || rs.includes(r))
  const personal = () => check(r === 'customer', 'Please sign in as a customer first.')
  function session(u) {
    delete s.sessions[token]
    if (u) {
      me = u
      r = u.role
      ctx.cookie = random()
      newToken = digest(ctx.cookie)
      s.sessions[newToken] = {
        id: u.id,
        expires: Date.now() + (u.role === 'customer' ? 86400000 : 28800000),
        version: u.sessionVersion || 0,
      }
    } else newToken = ''
  }
  const history = (x, text) => x.history.unshift({ at: now(), by: me.name, text, status: x.status })
  switch (a) {
    case 'logout':
      session(null)
      msg = 'Signed out.'
      break
    case 'login': {
      check(!me, 'Sign out before switching accounts.')
      const u = s.people.find((x) => x.email === email(p.email))
      const valid = await matches(p.password, u?.password || process.env.ADMIN_PASSWORD_HASH)
      check(valid && u?.active, 'Check your email and password.', 401)
      if (p.plan && u.role === 'customer') u.selection = { ...price(s, p.plan, p.months), key: random() }
      session(u)
      msg = 'Welcome, ' + u.name
      break
    }
    case 'changeOwnerPassword': {
      check(r === 'owner' && me.id === 'owner', 'Only the owner can change this password.', 403)
      check(p.newPassword === p.confirmPassword, 'The new passwords do not match.')
      check(await matches(p.currentPassword, me.password), 'The current password is incorrect.')
      check(p.newPassword !== p.currentPassword, 'Choose a different password.')
      me.password = await password(p.newPassword)
      me.sessionVersion = (me.sessionVersion || 0) + 1
      delete me.reset
      for (const [key, login] of Object.entries(s.sessions)) {
        if (login.id === me.id) delete s.sessions[key]
      }
      session(null)
      detail = 'Owner password changed. All owner sessions ended.'
      msg = 'Password changed. Sign in again with your new password.'
      break
    }
    case 'recover':
    case 'requestCode': {
      const u = a === 'recover' ? s.people.find((x) => x.email === email(p.email)) : me
      if (a === 'requestCode') personal()
      check(ctx.smtp, 'Email is not configured. Contact the desk.', 503)
      if (u?.role === 'customer' && u.active) {
        const code = String(randomInt(10000000, 100000000))
        u.reset = { purpose: a, hash: proof(u.id, code), expires: Date.now() + 600000 }
        ctx.mail = {
          to: u.email,
          subject: a === 'recover' ? 'Password reset' : 'Confirm your email',
          text:
            'Your Grow Wealth Research code is ' +
            code +
            '. It expires in 10 minutes. Never share this code.',
        }
      }
      msg = 'If eligible, you will receive a code by email. It expires in 10 minutes.'
      break
    }
    case 'resetPassword':
    case 'verifyEmail': {
      const reset = a === 'resetPassword'
      const u = reset ? s.people.find((x) => x.email === email(p.email)) : me
      check(
        u?.role === 'customer' &&
          u.active &&
          u.reset?.purpose === (reset ? 'recover' : 'requestCode') &&
          u.reset.expires > Date.now() &&
          equal(u.reset.hash, proof(u.id, txt(p.code, 10))),
        'That code is invalid or expired.',
        403,
      )
      if (reset) {
        u.password = await password(p.password)
        u.sessionVersion = (u.sessionVersion || 0) + 1
        msg = 'Password updated. Sign in again.'
      } else msg = 'Email verified.'
      u.verified = true
      delete u.reset
      detail = u.id
      break
    }
    case 'register': {
      check(!me && !p.company, 'Please sign out before creating a new account.')
      const person = contact(p)
      check(person.email && p.agree, 'Confirm the privacy notice.')
      check(
        !s.people.some((x) => x.email === person.email),
        'Email unavailable. Sign in or use account recovery.',
      )
      const id = seq(s, 'CU')
      const u = {
        ...person,
        id,
        role: 'customer',
        active: true,
        verified: false,
        kyc: 'Not started',
        attempt: 0,
        family: id,
        channels: ['Email'],
        created: now(),
        privacyAt: now(),
        password: await password(p.password),
      }
      s.people.push(u)
      session(u)
      if (p.plan) u.selection = { ...price(s, p.plan, p.months), key: random() }
      notify(
        s,
        u,
        'Account created',
        'Your account is ready. We will never ask for trading credentials. Your plans and receipts will appear in your dashboard.',
        ['Inbox'],
      )
      msg = 'Account created.'
      detail = id
      break
    }
    case 'enquiry':
    case 'addLead': {
      check(!p.company, 'Invalid form submission.')
      if (a === 'enquiry')
        check(
          !p.service ||
            p.service === 'General enquiry' ||
            s.plans.some((x) => x.active && x.name === p.service),
          'Choose a listed programme.',
        )
      if (a === 'addLead') allow('caller', 'support')
      check(p.agree, 'Please confirm permission to contact.')
      const l = lead(
        s,
        p,
        a === 'addLead'
          ? 'Manual'
          : ['Consultation', 'Pricing'].includes(p.source)
            ? p.source
            : 'Website',
      )
      if (a === 'addLead' && r === 'caller') {
        check(!l.assignee || l.assignee === me.id, 'That enquiry is already assigned.')
        l.assignee = me.id
      }
      ref = detail = l.id
      if (a === 'enquiry')
        notify(s, byId(s.people, 'owner'), 'New enquiry', 'Enquiry ' + l.id + ' is waiting in Leads.')
      msg = 'Enquiry recorded · ' + ref
      break
    }
    case 'import': {
      allow('support')
      check(
        Array.isArray(p.rows) && p.rows.length <= 500 && p.agree,
        'Confirm permission and import up to 500 rows.',
      )
      let n = 0,
        skip = 0,
        invalid = []
      p.rows.forEach((x, i) => {
        try {
          let d = contact(x)
          if (s.leads.some((l) => l.phone === d.phone || (d.email && d.email === l.email))) {
            skip++
            return
          }
          lead(s, x, 'Import')
          n++
        } catch {
          invalid.push(i + 2)
        }
      })
      detail = msg =
        n +
        ' added, ' +
        skip +
        ' duplicates. ' +
        (invalid.length ? 'Invalid rows ' + invalid.join(', ') : 'No invalid rows.')
      break
    }
    case 'assign': {
      allow('support')
      check(Array.isArray(p.ids) && p.ids.length > 0 && p.ids.length <= 100, 'Select 1–100 enquiries.')
      const staff = p.assignee ? byId(s.people, p.assignee) : null
      check(!staff || (staff.active && staff.role === 'caller'), 'Select an active caller.')
      const ids = [...new Set(p.ids)]
      for (const id of ids) {
        const l = byId(s.leads, id)
        check(
          !['Converted', 'Opted out'].includes(l.status),
          'Reopen the list. Some records have closed.',
          409,
        )
        l.assignee = staff?.id || ''
        history(l, staff ? 'Assigned to ' + staff.name : 'Assignment cleared')
      }
      notify(s, staff, 'Lead update', ids.length + ' enquiries assigned to you.')
      detail = ids.join(', ') + ' → ' + (staff?.id || 'Unassigned')
      msg = 'Updated ' + ids.length + ' assignments.'
      break
    }
    case 'lead': {
      allow('caller', 'support')
      const x = byId(s.leads, p.id)
      check(r !== 'caller' || x.assignee === me.id)
      check(
        p.revision === undefined || p.revision === x.history.length,
        'Another team member updated this lead. Reopen it before saving.',
        409,
      )
      if (r !== 'caller' && 'campaign' in p) x.campaign = txt(p.campaign, 80)
      if (p.assignee && r !== 'caller')
        check(
          s.people.some((t) => t.active && t.role === 'caller' && t.id === p.assignee),
          'Select an active caller.',
        )
      check(
        statuses.includes(p.status) && !(x.status === 'Opted out' && p.status !== 'Opted out'),
        'Invalid status or opted-out prospect.',
      )
      check(
        !['Interested', 'Follow-up'].includes(p.status) || p.due,
        'Choose a follow-up date and time.',
      )
      if (p.due)
        check(
          /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(p.due) && Number.isFinite(Date.parse(p.due)),
          'Check the follow-up time.',
        )
      if (p.due !== x.due) delete x.reminded
      Object.assign(x, {
        status: p.status,
        assignee: r === 'caller' ? me.id : txt(p.assignee),
        due: ['Converted', 'Opted out', 'Not interested'].includes(p.status) ? '' : txt(p.due),
      })
      if (x.status === 'Opted out') {
        for (const l of s.leads)
          if (l.phone === x.phone && l.id !== x.id && l.status !== 'Opted out') {
            l.status = 'Opted out'
            l.due = ''
            history(l, 'Contact permission withdrawn')
          }
      }
      if (x.assignee && x.status !== 'Opted out')
        notify(s, byId(s.people, x.assignee), 'Lead update', 'Review ' + x.id + ' in the CRM.')
      history(x, (p.called ? 'Call · ' : '') + (txt(p.note, 500) || 'Assignment or status updated'))
      break
    }
    case 'select':
      personal()
      me.selection = { ...price(s, p.plan, p.months), key: random() }
      msg = 'Plan selected.'
      break
    case 'kyc':
      personal()
      await kyc().start()
      break
    case 'review':
      throw new Problem('Manual KYC decisions are disabled.', 403)
    case 'consent': {
      personal()
      const q = me.selection
      check(
        q &&
          p.key === q.key &&
          p.terms === s.config.terms &&
          p.agree === true &&
          price(s, q.plan, q.months).base === q.base,
        'Reopen the current quote to continue.',
      )
      const test = mode() === TEST
      check(
        q.gateway === mode() &&
          q.gstPercent === taxRate() &&
          (test || (mode() === LIVE && p.amount === total(q.base, q.gstPercent) && p.gateway === LIVE)),
        'The price or checkout environment changed. Select this plan again.',
        409,
      )
      if (!test)
        check(
          approvedForLive(me, { consent: { terms: p.terms } }),
          'Contact the desk to complete enrolment.',
          403,
        )
      q.consent = {
        at: now(),
        terms: p.terms,
        name: me.name,
        test,
        ...(!test ? { approval: me.billing.at, amount: p.amount } : {}),
      }
      msg = 'Terms accepted.'
      break
    }
    case 'reference': {
      allow('finance')
      const u = byId(s.people, p.uid)
      const item = byId(s.plans, p.plan)
      const amount = Number(p.amount),
        months = Number(p.months)
      const reference = txt(p.reference, 80).toUpperCase()
      const validDate = (x) =>
        typeof x === 'string' &&
        /^20\d{2}-\d{2}-\d{2}$/.test(x) &&
        Number.isFinite(Date.parse(x)) &&
        day(x) === x
      check(
        u.role === 'customer' &&
          ['UPI', 'NEFT', 'Bank transfer', 'Other'].includes(p.mode) &&
          [1, 3, 6].includes(months) &&
          validDate(p.date) &&
          p.date <= day() &&
          validDate(p.start) &&
          Number.isSafeInteger(Math.round(amount * 100)) &&
          amount > 0 &&
          amount <= 99999999 &&
          +amount.toFixed(2) === amount &&
          /^[A-Z0-9][A-Z0-9._/-]{2,79}$/.test(reference) &&
          p.agree,
        'Check the amount, transaction date, method and reference.',
      )
      check(!s.payments.some((o) => o.externalRef === reference), 'Reference already recorded.', 409)
      ref = detail = seq(s, 'REF')
      s.payments.unshift({
        id: ref,
        uid: u.id,
        customer: u.name,
        label: item.name,
        plan: item.id,
        amount,
        months,
        mode: p.mode,
        externalRef: reference,
        at: p.date + 'T00:00:00+05:30',
        recordedAt: now(),
        recordedBy: me.name,
        start: p.start,
        end: addTerm(p.start, months),
        gateway: 'historical',
        status: 'Recorded',
        internal: true,
      })
      msg = 'Reference recorded in the finance register.'
      break
    }
    case 'pay': {
      personal()
      const q = me.selection,
        req = txt(p.request, 100)
      check(req && !me.hold && mode() !== 'off' && !s.config.pause, 'Checkout is unavailable.', 409)
      const duplicate = s.payments.find(
        (x) => x.uid === me.id && inGateway(x, mode()) && x.request === req,
      )
      if (duplicate) {
        ref = duplicate.id
        msg = 'Order retrieved.'
        break
      }
      check(
        q?.gateway === mode() &&
          q.gstPercent === taxRate() &&
          q.consent?.test === (mode() === TEST) &&
          q.consent.terms === s.config.terms &&
          q.key === p.key &&
          price(s, q.plan, q.months).base === q.base,
        'Quote changed. Choose the plan again.',
        409,
      )
      const pending = s.payments.find(
        (x) =>
          x.uid === me.id &&
          inGateway(x, mode()) &&
          ['Pending', 'Authorised', 'Creating'].includes(x.status),
      )
      if (pending) {
        ref = pending.id
        msg = 'Finish your open order first.'
        break
      }
      const o = {
        id: seq(s, 'ORD'),
        uid: me.id,
        label: byId(s.plans, q.plan).name,
        plan: q.plan,
        months: q.months,
        base: q.base,
        consent: q.consent,
        quote: q.key,
        customer: me.name,
        at: now(),
        amount: total(q.base, q.gstPercent),
        gstPercent: q.gstPercent,
        family: me.family,
        request: req,
        mode: 'Razorpay',
        receiptKey: 'gwr-' + random().slice(0, 30),
        gateway: mode(),
        test: mode() === TEST,
        status: 'Creating',
      }
      if (!o.test) {
        checkRelease(s, me, o)
        const { address, email, phone, registration, proprietor } = s.config
        o.issuer = { address, email, phone, registration, proprietor }
        check(
          o.amount === o.consent.amount &&
            !s.payments.some((x) => inGateway(x, LIVE) && x.quote === q.key && x.invoice),
          'Check your existing receipt before paying again.',
          409,
        )
      }
      s.payments.unshift(o)
      ctx.newOrder = structuredClone(o)
      ref = detail = o.id
      msg = 'Order created.'
      break
    }
    case 'verifyOrder':
    case 'checkOrder':
    case 'refund': {
      const result = ctx.entity
      const o = orderFor(s, token, a, p, !!result?.refund)
      let changed = false
      if (result) {
        check(
          result.refund ? result.refund.payment_id === o.providerPayment : result.order_id === o.ref,
          'Unexpected payment reference.',
          409,
        )
        changed = settle(s, result, o.gateway)
      }
      ref = o.id
      msg = o.status === 'Paid' ? 'Payment confirmed.' : 'Order status · ' + o.status
      if (!changed && a === 'checkOrder') return { token, msg, ref }
      break
    }
    case 'resumeOrder': {
      const o = orderFor(s, token, a, p)
      if (ctx.entity) {
        check(ctx.entity.order_id === o.ref, 'Unexpected payment reference.', 409)
        settle(s, ctx.entity, o.gateway)
      }
      if (o.status !== 'Pending') {
        ref = o.id
        msg = 'Order status · ' + o.status
        break
      }
      check(
        !me.hold &&
          o.status === 'Pending' &&
          inGateway(o, mode()) &&
          (o.test || o.gstPercent === taxRate()) &&
          o.consent?.terms === s.config.terms &&
          price(s, o.plan, o.months).base === o.base,
        'This order changed. Close it and choose the current plan.',
        409,
      )
      ref = o.id
      if (!o.test) checkRelease(s, me, o)
      msg = 'Order ready.'
      break
    }
    case 'abandon': {
      const o = orderFor(s, token, a, p)
      check(o.status === 'Pending', 'Refresh your order status first.', 409)
      o.status = 'Cancelled'
      msg = 'Order closed. Any later confirmation will appear in Payments.'
      break
    }
    case 'cancel': {
      const o = orderFor(s, token, a, p)
      check(o.invoice && o.status === 'Paid', 'This payment is unavailable for a refund.')
      o.status = 'Refund requested'
      activity(s, o, 'Refund requested. The desk will review this order.')
      msg = 'Request submitted.'
      break
    }
    case 'profile': {
      personal()
      const d = contact(p)
      if (me.phone !== d.phone) {
        check(await matches(p.password, me.password), 'Enter your password to change your number.', 403)
        delete me.billing
        me.phone = d.phone
      }
      me.channels = p.Email ? ['Email'] : []
      break
    }
    case 'push':
      check(me?.active)
      await ctx.device(s._c, me, p)
      msg = me.push ? 'Browser alerts enabled.' : 'Browser alerts disabled.'
      if (p.subscription)
        notify(s, me, 'Notifications enabled', 'You can turn off browser alerts at any time.', [
          'Inbox',
          'Push',
        ])
      break
    case 'complaint': {
      const name = r === 'customer' ? me.name : txt(p.name),
        mail = r === 'customer' ? me.email : email(p.email)
      check(p.agree, 'Please confirm the contact notice.')
      check(
        !p.company && name && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail) && txt(p.title) && txt(p.text),
        'Provide contact details, subject and message.',
      )
      ref = detail = seq(s, 'CASE')
      if (r !== 'customer') ctx.caseKey = random().slice(0, 32)
      s.complaints.unshift({
        id: ref,
        guestHash: ctx.caseKey ? digest(ctx.caseKey) : undefined,
        consentAt: now(),
        name,
        email: mail,
        uid: r === 'customer' ? me.id : null,
        title: txt(p.title),
        category: p.category === 'Support' ? 'Support' : 'Complaint',
        status: 'New',
        at: now(),
        thread: [{ at: now(), by: name, text: txt(p.text, 1500) }],
      })
      notify(s, byId(s.people, 'owner'), 'New case', 'Case ' + ref + ' is waiting for review.')
      if (r === 'customer')
        notify(s, me, 'Case received', 'Keep reference ' + ref + ' for your records.')
      msg = 'Case recorded · ' + ref
      break
    }
    case 'trackCase': {
      const c = s.complaints.find((x) => x.id === txt(p.id, 50).toUpperCase())
      check(
        c && !c.uid && equal(c.guestHash, digest(txt(p.key, 50))),
        'Please check the case number and private code.',
        403,
      )
      if (txt(p.note)) {
        c.thread.push({ at: now(), by: c.name, text: txt(p.note, 1200) })
        c.status = 'In progress'
        notify(s, byId(s.people, 'owner'), 'Case updated', 'An update is available for ' + c.id + '.')
      }
      ctx.caseView = { title: c.title, status: c.status, id: c.id, thread: c.thread }
      msg = 'Case retrieved.'
      detail = c.id
      break
    }
    case 'reply': {
      const c = byId(s.complaints, p.id)
      if (r === 'customer') check(c.uid === me.id)
      else allow('support', 'reviewer')
      check(txt(p.note), 'Write a response first.')
      check(
        r === 'customer' || ['In progress', 'Resolved', 'Closed'].includes(p.status),
        'Select a valid case status.',
      )
      c.status = r === 'customer' ? 'In progress' : txt(p.status)
      if (r === 'customer' || c.uid)
        notify(
          s,
          byId(s.people, r === 'customer' ? 'owner' : c.uid),
          'Case updated',
          'An update is available for ' + c.id + '.',
        )
      c.thread.push({ at: now(), by: me.name, text: txt(p.note, 1200) })
      break
    }

    case 'call': {
      allow('analyst')
      const old = p.id ? byId(s.calls, p.id) : null
      check(!old || r === 'owner' || old.authorId === me.id)
      check(!old || old.version === p.version, 'Changed by another user. Refresh and review.')
      check(!old || live(old) || old.status === 'Draft', 'Closed calls cannot be edited.')
      const correction = old && old.status !== 'Draft'
      const item = byId(s.plans, p.plan)
      check(item.active || correction, 'Choose an enabled programme.')
      const n = +p.entry,
        high = +p.high || n,
        stop = +p.stop,
        targets = (Array.isArray(p.targets) ? p.targets : []).filter(Boolean).map(Number)
      check(
        [n, high, stop, ...targets].every(Number.isFinite) &&
          txt(p.symbol) &&
          n > 0 &&
          high >= n &&
          stop > 0 &&
          targets.length &&
          targets.length <= 3 &&
          targets.every((x) => x > 0),
        'Check the instrument, entry range, stop and targets.',
      )
      check(
        p.side === 'Buy'
          ? stop < n && targets.every((x, i) => x > (i ? targets[i - 1] : high))
          : p.side === 'Sell' && stop > high && targets.every((x, i) => x < (i ? targets[i - 1] : n)),
        'For a buy, put the stop below entry and targets above it in rising order. Reverse this for a sell.',
      )
      check(
        /^\d{4}-\d{2}-\d{2}$/.test(p.valid) &&
          Number.isFinite(Date.parse(p.valid)) &&
          p.valid >= day() &&
          txt(p.note, 2000).length >= 12 &&
          txt(p.disclosure),
        'Add a valid expiry, disclosure and supporting research.',
      )
      if (['Futures', 'Options', 'Commodities'].includes(item.category))
        check(txt(p.contract), 'Enter contract / expiry and option details.')
      if (correction)
        check(
          p.plan === old.plan &&
            txt(p.reason) &&
            targets.length >= old.hit &&
            p.side === old.side &&
            txt(p.symbol).toUpperCase() === old.symbol,
          'Keep the original instrument, side and programme. Give a correction reason.',
        )
      const channels = ['SMS', 'Email', 'Push'].filter((k) => p[k])
      check(channels.length, 'Select a channel.')
      const c = old || {
        id: seq(s, 'RC'),
        history: [],
        created: now(),
        version: 0,
        hit: 0,
        audience: [],
        author: me.name,
        authorId: me.id,
      }
      if (correction) history(c, JSON.stringify({ ...c, history: undefined, audience: undefined }))
      Object.assign(c, {
        symbol: txt(p.symbol, 40).toUpperCase(),
        note: txt(p.note, 2000),
        disclosure: txt(p.disclosure, 600),
        side: p.side,
        entry: n,
        high,
        stop,
        targets,
        valid: p.valid,
        contract: txt(p.contract),
        channels,
        plan: p.plan,
        version: c.version + 1,
        filing: 'Pending',
        stages: {},
        status: correction ? old.status : p.publish ? 'Open' : 'Draft',
      })
      if (!correction) c.at = now()
      if (!old) s.calls.unshift(c)
      history(c, correction ? txt(p.reason, 500) : 'Saved ' + c.symbol + ' • ' + c.status)
      if (c.status !== 'Draft')
        broadcast(s, c, correction ? 'Call update' : 'New call', txt(p.reason) || c.note)
      detail = c.id + ' • ' + c.status
      msg =
        c.status === 'Draft'
          ? 'Draft saved.'
          : 'Published to ' + c.audience.length + ' eligible accounts.'
      break
    }
    case 'event': {
      allow('analyst')
      const c = byId(s.calls, p.id)
      check(r === 'owner' || c.authorId === me.id)
      check(live(c) && p.version === c.version, 'The call changed. Reopen the record.')
      check(txt(p.note), 'Enter an update for subscribers.')
      const target = p.status === 'Target hit'
      check(
        target || ['Stopped', 'Closed', 'Withdrawn', 'Expired', 'No entry'].includes(p.status),
        'Choose an outcome.',
      )
      if (target) {
        check(c.hit < c.targets.length, 'All targets recorded.')
        c.hit++
        c.status = c.hit === c.targets.length ? 'Closed' : 'Partial'
      } else c.status = p.status
      if (c.status === 'Closed' && !target && p.exit) {
        check(Number.isFinite(+p.exit) && +p.exit > 0, 'Enter a positive exit price.')
        c.exit = +p.exit
      }
      c.version++
      const text = (target ? 'Target ' + c.hit + ' · ' : '') + txt(p.note, 500)
      history(c, text)
      broadcast(s, c, target ? 'Target hit' : c.status === 'Stopped' ? 'Stop hit' : 'Call closed', text)
      detail += ' · ' + c.status
      break
    }
    case 'rationale': {
      allow('reviewer', 'analyst')
      const c = byId(s.calls, p.id)
      check(
        (r !== 'analyst' || c.authorId === me.id) &&
          c.status !== 'Draft' &&
          c.version === p.version &&
          ['Pending', 'Prepared', 'Sent', 'Filed'].includes(p.status) &&
          txt(p.note),
        'Enter a record note for a published call.',
      )
      c.filing = p.status
      c.filedAt = now()
      c.stages = { ...c.stages, [p.status]: c.filedAt }
      c.version++
      c.filingNote = txt(p.note, 1200)
      history(c, 'Rationale ' + c.filing + ' · ' + c.filingNote)
      if (p.status === 'Sent') broadcast(s, c, 'Rationale', c.note)
      detail += ' · ' + p.status
      break
    }
    case 'resend': {
      allow('support')
      const m = byId(s.messages, p.id)
      check(['Failed', 'Queued', 'Disabled'].includes(m.status), 'Already processed.')
      check(['Email', 'Push'].includes(m.channel))
      m.status = 'Queued'
      m.lastError = ''
      msg = 'Message ' + m.status.toLowerCase()
      break
    }
    case 'run': {
      allow()
      const n = s.messages.length
      for (const lead of s.leads.filter(dueLead)) {
        const user = s.people.find((u) => u.id === lead.assignee && u.active) || byId(s.people, 'owner')
        notify(s, user, 'Follow-up due', 'Follow up on ' + lead.id + ' in the CRM.')
        lead.reminded = day()
      }
      for (const sub of s.subs.filter((x) => renewalDue(s, x))) {
        const u = byId(s.people, sub.uid)
        if (!u.hold && u.active && sub.test) {
          notify(
            s,
            u,
            'Payment update',
            'Your preview of ' +
              sub.label +
              ' ends on ' +
              sub.end +
              '. You can renew it in Subscriptions. No automatic billing.',
          )
        } else if (inGateway(sub, LIVE) && eligible(sub) && approvedForLive(u)) {
          queue(s, u, 'Renewal', { key: sub.id, plan: sub.label, end: sub.end })
        }
        sub.reminded = day()
      }
      msg = 'Queue checked · ' + (s.messages.length - n) + ' reminder messages added.'
      break
    }
    case 'template': {
      allow()
      const t = s.templates.find((x) => x.event === p.event)
      check(t && txt(p.text) && txt(p.subject) && (!p.sms || txt(p.dlt)), 'Check the template fields.')
      Object.assign(t, {
        text: txt(p.text, 700),
        subject: txt(p.subject),
        dlt: txt(p.dlt),
        sms: !!p.sms,
        email: !!p.email,
        push: !!p.push,
      })
      detail = t.event
      break
    }
    case 'billingAccess': {
      check(r === 'owner' && mode() === LIVE, 'Only the Super Admin can manage live billing.', 403)
      const u = byId(s.people, p.id)
      check(
        u.role === 'customer' &&
          u.active &&
          p.terms === s.config.terms &&
          p.family === u.family &&
          p.phone === u.phone &&
          (u.billing?.at || '') === p.previous,
        'This record changed. Reopen the subscriber.',
        409,
      )
      if (p.enable === true) {
        check(!u.hold && p.confirm === true, 'Review the enrolment and current terms first.', 409)
        u.billing = { by: me.id, at: now(), terms: s.config.terms, family: u.family, phone: u.phone }
        msg = 'Live billing enabled for this subscriber.'
      } else {
        check(p.enable === false, 'Select a billing action.')
        delete u.billing
        msg = 'Live billing and research access withdrawn.'
      }
      detail = u.id + ' · ' + msg + ' · terms ' + s.config.terms
      notify(
        s,
        u,
        'Payment update',
        p.enable
          ? 'The desk has enabled checkout. You can continue from your dashboard.'
          : 'Billing access has changed. Please contact the desk.',
        ['Inbox'],
      )
      break
    }
    case 'member': {
      allow()
      const u = byId(s.people, p.id)
      check(u.role === 'customer')
      u.hold = !!p.hold
      const family = txt(p.family) || u.id
      if (family !== u.family) delete u.billing
      u.family = family
      detail += ' · ' + (u.hold ? 'Hold' : 'Active')
      break
    }
    case 'staff': {
      allow()
      const u = p.id ? byId(s.people, p.id) : { id: seq(s, 'EMP') }
      check(
        !['owner', 'customer'].includes(u.role) &&
          typeof p.role === 'string' &&
          Object.hasOwn(permission, p.role) &&
          p.role !== 'owner',
        'Protected account or invalid role.',
      )
      check(
        txt(p.name) &&
          /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email(p.email)) &&
          !s.people.some((x) => x.id !== u.id && x.email === email(p.email)),
        'Check the name and use a unique email.',
      )
      if (!p.id || p.password) u.password = await password(p.password)
      Object.assign(u, {
        name: txt(p.name, 70),
        role: p.role,
        email: email(p.email),
        active: !!p.active,
      })
      u.sessionVersion = (u.sessionVersion || 0) + 1
      u.verified = true
      u.channels = ['Email']
      u.created ||= now()
      if (!p.id) s.people.push(u)
      for (const k in s.sessions) if (s.sessions[k].id === u.id) delete s.sessions[k]
      if (!u.active || u.role !== 'caller')
        for (const l of s.leads)
          if (l.assignee === u.id) {
            l.assignee = ''
            history(l, 'Previous assignee removed')
          }
      detail = u.name + ' • ' + u.role + (u.active ? ' enabled' : ' disabled')
      break
    }
    case 'prices': {
      allow()
      let changes
      try {
        changes = validateSheet(p.rows, s.plans, s.config.limit)
      } catch (e) {
        throw new Problem(e.message)
      }
      for (const [id, fees] of Object.entries(changes)) byId(s.plans, id).prices = fees
      detail = Object.keys(changes).join(', ')
      msg = 'Updated ' + Object.keys(changes).length + ' programmes.'
      break
    }
    case 'plan': {
      allow()
      check(
        ['Equity', 'Futures', 'Options', 'Commodities', ...(p.id === 'all' ? ['Bundle'] : [])].includes(
          p.category,
        ),
        'Select a valid programme segment.',
      )
      const pl = p.id ? byId(s.plans, p.id) : { id: seq(s, 'PLAN') }
      const prices = { 1: Number(p[1] ?? 0), 3: Number(p[3] ?? 0), 6: Number(p[6] ?? 0) }
      check(
        txt(p.name) &&
          txt(p.desc) &&
          Object.values(prices).some((v) => v > 0) &&
          Object.values(prices).every((v) => Number.isInteger(v) && v >= 0 && v <= s.config.limit),
        'Set at least one valid whole-rupee fee within the cap.',
      )
      Object.assign(pl, {
        name: txt(p.name, 70),
        category: txt(p.category),
        desc: txt(p.desc, 300),
        features: txt(p.features, 500).split('\n').filter(Boolean),
        active: !!p.active,
        prices,
      })
      if (!p.id) s.plans.push(pl)
      detail = pl.name
      break
    }
    case 'website': {
      allow()
      for (const field of [
        'heading',
        'emphasis',
        'intro',
        'about',
        'email',
        'phone',
        'hours',
        'terms',
        'address',
        'audit',
        'registration',
        'disclosures',
        'escalation',
        'grievance',
      ])
        if (field in p) {
          check(txt(p[field]), 'Complete each field.')
          s.config[field] = txt(
            p[field],
            ['heading', 'emphasis'].includes(field)
              ? 38
              : ['disclosures', 'grievance', 'escalation'].includes(field)
                ? 3500
                : 500,
          )
        }
      if ('email' in p)
        check(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p.email), 'Provide a valid email address.')
      if (p.prefix) {
        check(
          /^[A-Z0-9-]{1,10}$/.test(p.prefix),
          'Use 1–10 uppercase letters, digits or hyphens for the invoice prefix.',
        )
        s.config.prefix = p.prefix
      }
      detail = 'Updated public content'
      break
    }
    case 'ledger': {
      allow()
      check(
        /^\d{4}-(0[1-9]|1[0-2])$/.test(p.month) && p.month <= day().slice(0, 7),
        'Select a valid month.',
      )
      const row = { month: p.month }
      for (const f of ['open', 'received', 'closed', 'impersonation']) {
        check(Number.isInteger(+p[f]) && +p[f] >= 0, 'Check the totals.')
        row[f] = +p[f]
      }
      check(
        row.closed <= row.open + row.received && row.impersonation <= row.received,
        'The totals do not reconcile.',
      )
      s.ledger = [row, ...s.ledger.filter((x) => x.month !== row.month)].sort((a, b) =>
        b.month.localeCompare(a.month),
      )
      detail = p.month
      break
    }
    case 'settings': {
      allow()
      s.config.pause = !!p.pause
      detail = 'Pause ' + s.config.pause
      break
    }
    default:
      check(false, 'Unknown operation.')
  }
  record(s, me, a, detail || ref || msg)
  s.rev++
  return { token: newToken, msg, ref }
}
