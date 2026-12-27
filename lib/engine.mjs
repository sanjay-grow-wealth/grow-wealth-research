import { randomInt } from 'node:crypto'
import {
  check,
  Problem,
  random,
  proof,
  digest,
  matches,
  password,
  equal,
  requireSecondFactor,
} from './server/security.mjs'
import { mode, verifyDetails } from './server/payments.mjs'
import { kyc } from './server/kyc.mjs'
import { validateSheet } from './prices.mjs'
import {
  statuses,
  permission,
  refundAmount,
  day,
  addTerm,
  total,
  eligible,
  hasAccess,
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
    kyc().canActivate(u) &&
    c.status !== 'Draft' &&
    c.audience.includes(u.id) &&
    !u.hold &&
    u.kyc === 'Approved' &&
    s.subs.some(
      (x) =>
        x.uid === u.id && eligible(x) && (x.plan === 'all' || x.plan === c.plan || c.plan === 'all'),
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
  for (const p of s.payments.filter((x) => !x.test)) {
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
    paymentMode: mode(),
    kycEnabled: kyc().available,
    config: s.config,
    plans: s.plans.filter((x) => x.active || (r && r !== 'customer')),
    ledger: s.ledger,
    me: u ? cleanPerson(u) : null,
  }
  if (!r) return pub
  if (r === 'customer')
    return {
      ...pub,
      subs: s.subs.filter((x) => x.uid === u.id),
      payments: s.payments.filter((x) => x.uid === u.id),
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
    templates: allowed('templates') || r === 'analyst' ? s.templates : [],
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
      subscribers: count(s.subs, 'status'),
      messages: count(s.messages, 'status'),
      collections: s.payments
        .filter((x) => !x.test)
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
        s.subs.filter((x) => eligible(x)),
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
  return { plan, months: +months, base }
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
function paidTest(s, o) {
  if (o.invoice) return 'This test order has already been recorded.'
  o.invoice = 'TEST-' + seq(s, s.config.prefix)
  o.status = 'Paid'
  o.paidAt = now()
  const u = byId(s.people, o.uid)
  notify(
    s,
    u,
    'Checkout test',
    'Test successful for ' + o.label + '. No funds moved and no subscription was activated.',
  )
  if (u.selection?.key === o.quote) delete u.selection
  return 'Test successful. No charge or research access.'
}
export function settle(s, entity) {
  const o = s.payments.find((x) => x.ref === entity.order_id && x.gateway === 'razorpay_test')
  if (!o) return false
  const outcome = verifyDetails(o, entity)
  if (o.invoice || outcome === 'Pending' || (o.status === outcome && o.providerPayment === entity.id))
    return false
  check(
    !s.payments.some((x) => x !== o && x.providerPayment === entity.id),
    'Duplicate payment reference.',
    409,
  )
  if (outcome === 'Paid') paidTest(s, o)
  else o.status = 'Failed'
  o.providerPayment = entity.id
  record(s, { name: 'Razorpay test' }, 'Verified test payment', o.id + ' · ' + outcome)
  s.rev++
  return true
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
  if (!kyc().canActivate(u)) return false
  if (c.plan === 'all') return hasAccess(s, u)
  return hasAccess(s, u, c.plan)
}
function broadcast(s, c, event, note) {
  check(!s.config.pause, 'Research publishing is currently paused.')
  if (event === 'New call')
    c.audience = s.people.filter((u) => u.role === 'customer' && canNotify(s, c, u)).map((u) => u.id)
  for (const id of new Set(c.audience)) {
    const u = byId(s.people, id)
    if (canNotify(s, c, u)) queue(s, u, event, { key: c.id + '-' + c.version, note }, c, c.channels)
  }
}
const live = (c) => ['Open', 'Partial'].includes(c.status)
export function tick(s) {
  let changed = false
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
      if (u.role === 'owner') requireSecondFactor(u, p.otp)
      session(u)
      msg = 'Welcome, ' + u.name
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
        'Your account is ready. We will never ask for trading credentials. KYC and paid research are currently unavailable.',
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
      msg = 'Plan selected for a checkout test.'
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
          p.agree &&
          price(s, q.plan, q.months).base === q.base,
        'Reopen the current quote to continue.',
      )
      q.consent = { at: now(), terms: p.terms, name: me.name, test: true }
      msg = 'Test acknowledgement recorded.'
      break
    }
    case 'pay':
    case 'manual': {
      if (a === 'manual') allow('finance')
      else personal()
      const u = a === 'manual' ? byId(s.people, p.id) : me
      const q = u.selection
      const req = txt(p.request, 100)
      check(req, 'Missing checkout reference.')
      const duplicate = s.payments.find((x) => x.uid === u.id && x.request === req)
      if (duplicate) {
        ref = duplicate.id
        msg = 'Already recorded.'
        break
      }
      check(
        mode() !== 'off' &&
          u.role === 'customer' &&
          u.active &&
          !u.hold &&
          q?.consent?.test &&
          q.consent.terms === s.config.terms &&
          q.key === p.key &&
          price(s, q.plan, q.months).base === q.base,
        'Quote changed or unavailable. Reopen the plan.',
        409,
      )
      check(
        !s.payments.some((x) => x.uid === u.id && x.status === 'Pending'),
        'Resolve your pending test order first.',
      )
      const manual = a === 'manual',
        gateway = manual ? 'manual_test' : mode()
      if (manual)
        check(
          ['UPI', 'NEFT', 'Bank transfer', 'Other'].includes(p.mode) &&
            p.verified &&
            +p.amount === total(q.base) &&
            txt(p.ref) &&
            !s.payments.some((x) => x.ref === 'TEST-' + txt(p.ref)),
          'Check test reference, amount and method.',
        )
      if (gateway === 'mock')
        check(['Paid', 'Pending', 'Failed', 'Cancelled'].includes(p.outcome), 'Choose a test outcome.')
      const o = {
        id: seq(s, 'ORD'),
        uid: u.id,
        label: byId(s.plans, q.plan).name,
        plan: q.plan,
        months: q.months,
        base: q.base,
        consent: q.consent,
        quote: q.key,
        customer: u.name,
        at: now(),
        amount: total(q.base),
        request: req,
        mode: manual
          ? 'Test ' + p.mode
          : gateway === 'mock'
            ? 'Mock ' + (['Card', 'UPI', 'Net banking'].includes(p.mode) ? p.mode : 'UPI')
            : 'Razorpay test',
        ref: manual ? 'TEST-' + txt(p.ref) : seq(s, 'TEST'),
        gateway,
        test: true,
        status: 'Pending',
      }
      if (gateway === 'razorpay_test') o.ref = await ctx.createRemote(o)
      s.payments.unshift(o)
      ref = detail = o.id
      msg = 'Test order saved.'
      if (manual || (gateway === 'mock' && p.outcome === 'Paid')) msg = paidTest(s, o)
      else if (gateway === 'mock') o.status = p.outcome
      break
    }
    case 'verifyOrder': {
      personal()
      const o = byId(s.payments, p.id)
      check(o.uid === me.id && o.gateway === 'razorpay_test')
      if (!o.invoice) settle(s, await ctx.paymentDetails(o, p))
      ref = o.id
      msg = o.invoice ? 'Test payment verified.' : 'Check the order for confirmation.'
      break
    }
    case 'abandon': {
      personal()
      const o = byId(s.payments, p.id)
      check(o.uid === me.id && o.test && o.gateway === 'razorpay_test' && o.status === 'Pending')
      o.status = 'Cancelled'
      msg = 'Test order closed locally. Late verified test events still reconcile.'
      break
    }
    case 'resolve': {
      const o = byId(s.payments, p.id)
      check(
        o.test &&
          o.gateway === 'mock' &&
          (r === 'owner' || r === 'finance' || o.uid === me?.id) &&
          typeof p.paid === 'boolean',
      )
      if (o.invoice) {
        msg = 'Already confirmed.'
        break
      }
      check(o.status === 'Pending', 'This order has already closed.')
      if (p.paid) msg = paidTest(s, o)
      else {
        o.status = 'Failed'
        msg = 'Test payment failed.'
      }
      break
    }
    case 'cancel':
    case 'refund': {
      const o = byId(s.payments, p.id)
      check(o.test && o.invoice, 'Only test transactions are supported.')
      if (a === 'cancel') {
        personal()
        check(o.uid === me.id && o.status === 'Paid')
        o.status = 'Refund requested'
      } else {
        allow('finance')
        check(['Paid', 'Refund requested'].includes(o.status) && p.agree)
        o.status = 'Refunded'
        o.refund = o.amount
        o.refundedAt = now()
      }
      msg = 'Updated test record. No money moved.'
      break
    }
    case 'profile': {
      personal()
      const d = contact(p)
      if (me.phone !== d.phone) {
        check(await matches(p.password, me.password), 'Enter your password to change your number.', 403)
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
      let n = s.messages.length
      for (const sub of s.subs.filter((x) => eligible(x) && x.end <= offset(7))) {
        const u = byId(s.people, sub.uid)
        if (u.active && !u.hold)
          queue(s, u, 'Renewal', { key: sub.id + '-' + day(), plan: sub.label, end: sub.end })
      }
      for (const m of s.messages.filter((x) => x.status === 'Queued'))
        check(['Email', 'Push'].includes(m.channel))
      m.status = 'Queued'
      m.lastError = ''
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
    case 'member': {
      allow()
      const u = byId(s.people, p.id)
      check(u.role === 'customer')
      u.hold = !!p.hold
      u.family = txt(p.family) || u.id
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
