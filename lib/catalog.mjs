export const brand = 'Grow Wealth Research'
export const money = (v) => '₹' + Number(v || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })
export const whatsapp =
  'https://wa.me/918871803818?text=' +
  encodeURIComponent('Hello, I have a question about Grow Wealth Research.')
export const tax = (base, percent = 18) => Math.round(base * percent) / 100
export const total = (base, percent = 18) => +(base + tax(base, percent)).toFixed(2)
export const LIVE = 'razorpay_live'
export const TEST = 'razorpay_test'
export const isGateway = (gateway) => gateway === LIVE || gateway === TEST
export const inGateway = (o, gateway) =>
  isGateway(gateway) && o?.gateway === gateway && o.test === (gateway === TEST) && !o.internal
export const date = (iso, time = false) =>
  iso
    ? new Date(iso).toLocaleString('en-IN', {
        timeZone: 'Asia/Kolkata',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        ...(time ? { hour: '2-digit', minute: '2-digit' } : {}),
      })
    : '—'
export const day = (ms = Date.now()) =>
  new Date(Number(new Date(ms)) + 19800000).toISOString().slice(0, 10)
export const offset = (days) => day(Date.now() + 86400000 * days)
export const addTerm = (start, months) => {
  const d = new Date(start + 'T00:00Z')
  const end = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + months, 1))
  const last = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() + 1, 0)).getUTCDate()
  end.setUTCDate(Math.min(d.getUTCDate(), last + 1) - 1)
  return end.toISOString().slice(0, 10)
}
export const periods = { 1: 'Monthly', 3: 'Quarterly', 6: 'Half-yearly' }
export const programmes = [
  [
    'cash',
    'Equity',
    'Intraday Cash Plus',
    'Short-term equity setups with entry zones, risk limits and exit updates.',
    ['Equity watchlist', 'Entry and exit alerts', 'Weekly market outlook'],
  ],
  [
    'pro',
    'Equity',
    'Intraday Cash Pro',
    'Broader intraday coverage with additional context on active setups.',
    ['Expanded equity watchlist', 'Updated risk levels', 'Pre-market notes'],
  ],
  [
    'futures',
    'Futures',
    'Index & Stock Futures',
    'Contract-specific research with expiry details and defined risk levels.',
    ['Contract and expiry details', 'Entry conditions', 'Exit and rollover notes'],
  ],
  [
    'options',
    'Options',
    'Stock & Index Option Plus',
    'Selected stock and index options with a clear strike, expiry and rationale.',
    ['Strike and expiry details', 'Risk notes', 'Weekly options watchlist'],
  ],
  [
    'index',
    'Options',
    'Index Option Pro',
    'Index-focused research with volatility context and scenario updates.',
    ['Volatility analysis', 'Index options watchlist', 'Position updates'],
  ],
  [
    'mcx',
    'Commodities',
    'MCX Commodity Elite',
    'Research across metals and energy contracts in day and evening sessions.',
    ['Metals and energy', 'Session notes', 'Contract updates'],
  ],
  [
    'all',
    'Bundle',
    'All-in-One Research',
    'Follow the entire desk with a single subscription across four segments.',
    ['All equity programmes', 'Futures and options', 'Commodity coverage'],
  ],
].map(([id, category, name, desc, features]) => ({
  id,
  category,
  name,
  desc,
  features,
  prices: {},
  active: true,
}))
export const publicInfo = {
  heading: 'Research you',
  emphasis: 'can act on.',
  intro:
    'Follow Indian equities, futures, options and commodities with clear entry levels, stop-losses and the reasoning behind each call.',
  about:
    'We organise market research around three questions. What supports the idea? Where does the risk change? When does the idea expire?',
  email: 'growwealthresearchprop@gmail.com',
  phone: '+91 92036 03818',
  hours: 'Monday to Friday, 9 am – 6 pm IST',
  pause: false,
  delivery: 'Queued',
  terms: '1.0',
  prefix: 'INV',
  limit: 151000,
  issued: '',
  disclosures:
    'The desk will publish verified interests, ownership, relationships, disciplinary history and material conflicts before paid service begins.',
  escalation: 'Contact Sanjay Gupta, proprietor, for internal escalation.',
  grievance: 'Contact the desk first and keep your case number.',
  audit: 'Awaiting verified audit information.',
  proprietor: 'Sanjay Gupta',
  address:
    '175, Naya Bajar No. 1, Umamistri Ke Talaiya, Damoh, Damoh Khas, PO Damoh, District Damoh, Madhya Pradesh – 470661',
  registration: 'Registration details pending verification',
}
export const roles = {
  owner: 'Super Admin',
  analyst: 'Research analyst',
  reviewer: 'Compliance reviewer',
  caller: 'Tele-caller',
  support: 'Operations & support',
  finance: 'Finance',
  manager: 'Management · read only',
  customer: 'Subscriber',
}
export const sections = {
  overview: 'Overview',
  leads: 'Leads',
  followups: 'Follow-ups',
  customers: 'Subscribers',
  kyc: 'KYC review',
  payments: 'Payments',
  plans: 'Plans & pricing',
  calls: 'Research calls',
  rationale: 'Rationale register',
  messages: 'Message centre',
  templates: 'Templates',
  complaints: 'Complaints',
  reports: 'Reports',
  team: 'Team & roles',
  website: 'Website content',
  audit: 'Audit trail',
  settings: 'Launch settings',
}
export const permission = {
  owner: Object.keys(sections),
  analyst: ['overview', 'calls', 'rationale'],
  reviewer: ['overview', 'kyc', 'calls', 'rationale', 'messages', 'complaints', 'audit'],
  caller: ['overview', 'leads', 'followups'],
  support: ['overview', 'leads', 'followups', 'customers', 'kyc', 'messages', 'complaints'],
  finance: ['overview', 'payments', 'customers', 'reports'],
  manager: ['overview', 'reports'],
}
export const statuses = [
  'New',
  'Not picked',
  'Follow-up',
  'Interested',
  'Not interested',
  'Payment raised',
  'Converted',
  'Opted out',
]
export const events = [
  'New call',
  'Call update',
  'Target hit',
  'Stop hit',
  'Call closed',
  'Rationale',
  'Subscription',
  'Renewal',
  'New enquiry',
  'Lead update',
  'New case',
  'Case received',
  'Case updated',
  'Payment update',
  'Follow-up due',
]
export const currentTerm = (s, today = day()) =>
  s.status === 'Active' && s.start <= today && s.end >= today
export const eligible = (sub, pl, today = day()) =>
  !sub.test &&
  sub.status === 'Active' &&
  sub.start <= today &&
  sub.end >= today &&
  (!pl || sub.plan === 'all' || sub.plan === pl)
export const hasAccess = (s, user, pl) =>
  user?.kyc === 'Approved' &&
  !user.hold &&
  user.active &&
  s.subs.some((sub) => sub.uid === user.id && eligible(sub, pl))
export const menuCustomer = {
  overview: 'My desk',
  calls: 'Research calls',
  subscriptions: 'Subscriptions',
  payments: 'Payments & receipts',
  profile: 'My profile',
  complaints: 'Help & complaints',
}
export const disclaimer =
  'Securities markets involve risk, including loss of capital. Review all relevant documents before investing. Registration and certification do not assure returns or guarantee the performance of an intermediary.'
export const standardTerms = [
  'The fee covers research for the selected service and period. Decisions and order execution remain yours. Never provide brokerage credentials or transfer investment capital to the research desk.',
  'You can lose money, including the full amount committed to a position. Derivatives can create additional losses. No return, accuracy rate or recovery is promised.',
  'The firm checks eligibility and applicable family fee limits. Fees and statutory charges appear separately. Use verified channels only. CeFCoM is an optional centralised fee collection mechanism where available.',
  'For covered early terminations the unused portion is refundable on a proportionate basis. Contact the desk for issues, then use the published escalation routes. There is no automatic renewal here.',
  'Identity checks, interactions and service records must be handled under applicable retention rules. Review the Investor Charter and conflicts disclosure before proceeding.',
]
export const publicRoutes = [
  '',
  'pricing',
  'services',
  'contact',
  'about',
  'compliance',
  'faqs',
  'privacy',
  'terms',
  'refund',
  'login',
  'signup',
  'onboarding',
  'accessibility',
  'desk',
  'crm-preview',
]
export const statusColor = (s) =>
  /^(Active|Converted|Approved|Delivered|Open|Paid|Resolved|Sent|Filed|Verified|Enabled|Published|Prepared|Cleared|Scheduled)/.test(
    s,
  )
    ? 'okay'
    : /^(Failed|Stopped|Rejected|Disabled|Blocked|Opted out|Expired|Withdrawn|Suppressed|Cancelled|Suspended|Revoked)/.test(
          s,
        )
      ? 'bad'
      : /^(Pending|Review|Partial|New|Follow|Waiting|Under|Processing|Refund)/.test(s)
        ? 'wait'
        : ''

export function refundAmount(s, o) {
  const sub = s.subs.find((x) => x.order === o.id)
  if (!sub) return 0
  const span = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000) + 1
  return (
    Math.round(
      o.amount * Math.max(0, Math.min(1, span(day(), sub.end) / span(sub.start, sub.end))) * 100,
    ) / 100
  )
}

export const docs = [
  ['disclaimer', 'Disclaimer'],
  ['escalation-matrix', 'Escalation matrix'],
  ['code-of-conduct', 'Code of conduct'],
  ['audit-status', 'Audit status'],
  ['disclosures', 'Disclosures'],
  ['grievance-redressal', 'Grievance redressal'],
  ['complaints', 'Complaint data'],
  ['investor-charter', 'Investor Charter'],
  ['pmla-policy', 'PMLA policy'],
]
