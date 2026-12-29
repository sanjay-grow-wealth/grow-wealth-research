'use client'
import { PushSettings } from './Notifications'
import Link from 'next/link'
import { useState, useEffect } from 'react'
import {
  Gauge,
  Users,
  CalendarClock,
  Contact,
  FileCheck2,
  WalletCards,
  Layers,
  ChartNoAxesCombined,
  BookOpen,
  MessagesSquare,
  Files,
  LifeBuoy,
  ChartColumn,
  ShieldCheck,
  Globe,
  History,
  Settings,
  User,
  LogOut,
  ArrowUpRight,
  ArrowRight,
  Menu,
  X,
  RefreshCw,
  Bell,
  FileDown,
} from 'lucide-react'
import { useApp, Logo, Theme, Field, Form, Submit, Tick, Badge, Confirm, Title, Empty } from './Shared'
import {
  roles,
  day,
  date,
  permission,
  sections,
  menuCustomer,
  money,
  currentTerm,
  offset,
} from '../lib/catalog.mjs'
import { Table, col, tag, when, button, person, service } from './Tables'
import { Leads, Customers, Team, Cases, Profile } from './Crm'
import { Calls, Messages, Templates, CallDetail } from './Research'
import { Catalogue, Payments, Subscriptions } from './Billing'
import { sheet } from './Files'

const icons = {
  overview: Gauge,
  leads: Users,
  followups: CalendarClock,
  customers: Contact,
  kyc: FileCheck2,
  payments: WalletCards,
  plans: Layers,
  calls: ChartNoAxesCombined,
  rationale: BookOpen,
  messages: MessagesSquare,
  templates: Files,
  complaints: LifeBuoy,
  reports: ChartColumn,
  team: ShieldCheck,
  website: Globe,
  audit: History,
  settings: Settings,
  profile: User,
  subscriptions: Layers,
}
const groups = [
  ['Workspace', ['overview', 'reports']],
  ['Client management', ['leads', 'followups', 'customers', 'kyc', 'payments', 'plans']],
  ['Research & delivery', ['calls', 'rationale', 'messages', 'templates', 'complaints']],
  ['Administration', ['team', 'website', 'audit', 'settings']],
]
const href = (area, key) => '/' + area + (key === 'overview' ? '' : '/' + key)
const views = {
  overview: Overview,
  leads: Leads,
  followups: () => <Leads follow />,
  customers: Customers,
  kyc: () => <Customers review />,
  payments: Payments,
  plans: Catalogue,
  calls: Calls,
  rationale: () => <Calls register />,
  messages: Messages,
  templates: Templates,
  complaints: Cases,
  reports: Reports,
  team: Team,
  website: Website,
  audit: Audit,
  settings: SettingsPanel,
  profile: Profile,
  subscriptions: Subscriptions,
}
export default function Workspace({ area, view }) {
  const { me, ready, act, d, refresh, notify } = useApp(),
    [open, set] = useState(false)
  useEffect(() => {
    set(false)
  }, [view, me?.id])
  const customer = area === 'customer',
    names = customer ? menuCustomer : sections
  const keys =
    me?.role === 'customer'
      ? Object.keys(menuCustomer)
      : (permission[me?.role] || []).filter((k) => k !== 'kyc' || d.kycEnabled)
  const admin = me?.role !== 'customer'
  if (!ready)
    return (
      <p className="loading" role="status">
        Opening workspace…
      </p>
    )
  if (!me || admin === customer || !keys.includes(view))
    return (
      <main className="wrap section stack center" id="main">
        <Logo />
        <h1>{!me ? 'Sign in to your workspace' : 'Access restricted'}</h1>
        <p>
          {me
            ? 'This screen is outside the permissions of your current role.'
            : 'Sign in with the account assigned to you.'}
        </p>
        <div className="actions center">
          <Link href={me ? (admin ? '/admin' : '/customer') : '/login'} className="btn">
            {me ? 'My dashboard' : 'Sign in'}
          </Link>
        </div>
      </main>
    )
  const View = views[view]
  return (
    <div
      className="workspace"
      onKeyDown={(e) => {
        if (e.key === 'Escape') set(false)
      }}
    >
      <aside className={'rail ' + (open ? 'expanded' : '')}>
        <div className="spread">
          <Logo />
          <button
            onClick={() => set(!open)}
            className="icon railToggle"
            aria-expanded={open}
            aria-label={open ? 'Close navigation' : 'Open navigation'}
            aria-controls="desk-links"
          >
            {open ? <X /> : <Menu />}
          </button>
        </div>
        <nav aria-label="Dashboard" id="desk-links">
          {(customer ? [['My account', keys]] : groups).map(
            ([title, group]) =>
              group.some((k) => keys.includes(k)) && (
                <div key={title}>
                  <small>{title}</small>
                  {group
                    .filter((k) => keys.includes(k))
                    .map((k) => {
                      const Icon = icons[k]
                      return (
                        <Link
                          key={k}
                          href={href(area, k)}
                          aria-current={k === view ? 'page' : undefined}
                          onClick={() => set(false)}
                        >
                          <Icon />
                          {names[k]}
                        </Link>
                      )
                    })}
                </div>
              ),
          )}
          <div>
            <small>Explore</small>
            <Link href="/">
              <Globe />
              Visit website
            </Link>
            <Link href="/compliance">
              <BookOpen />
              Investor Charter
            </Link>
          </div>
        </nav>
      </aside>
      <div className="deskBody">
        <header className="deskTop spread">
          <div className="row">
            <span className="avatar">
              {me.name
                .split(' ')
                .map((n) => n[0])
                .slice(0, 2)
                .join('')}
            </span>
            <div>
              <b>{me.name}</b>
              <small>{roles[me.role]}</small>
            </div>
          </div>
          <div className="row">
            {!customer && <DeskAlerts />}
            <Theme />
            <button
              className="icon"
              aria-label="Refresh records"
              title="Refresh records"
              onClick={() => refresh().then(() => notify('Refresh requested.'))}
            >
              <RefreshCw />
            </button>
            <button
              className="icon"
              aria-label="Sign out"
              title="Sign out"
              onClick={() => act('logout', {}, { go: '/' })}
            >
              <LogOut />
            </button>
          </div>
        </header>
        <main id="main" className="deskMain stack">
          <div className="spread deskHeading">
            <div>
              <div className="over">{customer ? 'Subscriber' : 'Operations'} / Grow Wealth</div>
              <h1>{names[view]}</h1>
            </div>
            <small className="row">
              <CalendarClock size={17} />
              {date(day())} · IST
            </small>
          </div>
          {d.config.pause && <div className="alert">New orders and publishing are paused.</div>}
          {customer && me.hold && (
            <div className="alert danger">
              Research access on hold. Contact support to review your account.
            </div>
          )}
          <View key={me.id + view} />
        </main>
        <div className="deskBottom spread">
          <span>
            {d.paymentMode === 'razorpay_live'
              ? 'Live payments · Razorpay'
              : d.paymentMode === 'razorpay_test'
                ? 'Preview plans · No charges'
                : 'Checkout closed'}
          </span>
          <Link href="/compliance">Investor protection</Link>
        </div>
      </div>
    </div>
  )
}

function Stats({ list, area = 'admin' }) {
  return (
    <div className="stats">
      {list.map(([k, n, t], i) => {
        const Icon = icons[k]
        return (
          <Link href={href(area, k)} key={i} className="card metric">
            <div className="spread">
              <span className="tile">
                <Icon size={20} />
              </span>
              <ArrowUpRight size={16} />
            </div>
            <strong>{n}</strong>
            <small>{t}</small>
          </Link>
        )
      })}
    </div>
  )
}
function Overview() {
  const { d, me } = useApp()
  if (me.role === 'customer') return <Subscriber />
  if (me.role === 'manager') return <Reports />
  const allowed = permission[me.role],
    can = (k) => allowed.includes(k)
  const list = [
    ['leads', d.leads.length, 'Total leads'],
    [
      'customers',
      new Set(
        d.subs
          .filter((s) => (d.paymentMode !== 'razorpay_live' || s.test === false) && currentTerm(s))
          .map((s) => s.uid),
      ).size,
      'Current plan holders',
    ],
    [
      'calls',
      d.calls.filter((x) => ['Open', 'Partial'].includes(x.status)).length,
      'Live research calls',
    ],
    ['payments', money(d.metrics?.collections), 'Net collections'],
    ['followups', d.leads.filter((x) => x.due && x.due.slice(0, 10) <= day()).length, 'Follow-ups due'],
    ['messages', d.messages.filter((x) => x.status === 'Failed').length, 'Failed deliveries'],
    [
      'complaints',
      d.complaints.filter((x) => !['Closed', 'Resolved'].includes(x.status)).length,
      'Unresolved cases',
    ],
    [
      'rationale',
      d.calls.filter((x) => x.filing !== 'Filed' && x.status !== 'Draft').length,
      'Unfiled records',
    ],
    ['calls', d.calls.filter((x) => x.status === 'Draft').length, 'Drafts'],
    [
      'payments',
      d.payments.filter((x) => x.gateway === d.paymentMode && x.status === 'Refund requested').length,
      'Refund requests',
    ],
  ].filter(([k]) => can(k))
  return (
    <>
      {can('payments') && d.payments.some((o) => o.needsReview && o.status !== 'Refunded') && (
        <p className="alert" role="status">
          Payment received without activation.{' '}
          <Link className="textLink" href="/admin/payments">
            Review the payment and refund status
          </Link>
        </p>
      )}
      <Stats list={list.slice(0, 4)} />
      <div className="cards2">
        {can('leads') ? (
          <Trend />
        ) : can('reports') ? (
          <Bars title="Subscription mix" values={d.metrics.plans} />
        ) : (
          <Bars title="Research activity" values={counts(d.calls, 'status')} />
        )}
        <section className="card stack">
          <h2>Needs attention</h2>
          <div className="checklist">
            {[
              ...new Map(
                list
                  .slice(4)
                  .concat(
                    [
                      ['calls', d.calls.filter((c) => c.status === 'Draft').length, 'Drafts'],
                      ['followups', d.leads.filter((l) => l.status === 'New').length, 'New enquiries'],
                      [
                        'payments',
                        d.payments.filter((o) => o.gateway === d.paymentMode && o.status === 'Pending')
                          .length,
                        'Pending payments',
                      ],
                      [
                        'customers',
                        d.subs.filter(
                          (s) =>
                            (d.paymentMode !== 'razorpay_live' || s.test === false) &&
                            currentTerm(s) &&
                            s.end <= offset(7),
                        ).length,
                        'Expiring soon',
                      ],
                      [
                        'rationale',
                        d.calls.filter((c) => c.filing === 'Pending' && c.status !== 'Draft').length,
                        'Pending preparation',
                      ],
                    ].filter(([k]) => can(k)),
                  )
                  .map((x) => [x[2], x]),
              ).values(),
            ]
              .slice(0, 5)
              .map(([k, n, t], i) => (
                <Link key={i} href={href('admin', k)}>
                  <span>{t}</span>
                  <b>{n}</b>
                  <ArrowRight size={17} />
                </Link>
              ))}
          </div>
        </section>
      </div>
      {can('leads') ? (
        <Table
          title="Recent enquiries"
          rows={d.leads.slice(0, 5)}
          cols={[col('Name', 'name'), tag(), col('Service', 'service'), col('Source', 'source'), when()]}
          allowExport={false}
        >
          <Link className="textLink" href="/admin/leads">
            All leads <ArrowRight />
          </Link>
        </Table>
      ) : can('calls') ? (
        <Calls />
      ) : (
        <Payments />
      )}
    </>
  )
}
function Subscriber() {
  const { d, me, show } = useApp(),
    subs = d.subs.filter(
      (s) => (d.paymentMode !== 'razorpay_live' || s.test === false) && currentTerm(s),
    ),
    pending = d.payments.find(
      (o) => o.gateway === d.paymentMode && ['Pending', 'Authorised', 'Creating'].includes(o.status),
    )
  return (
    <>
      {(me.selection || pending) && (
        <div className="card spread">
          <div>
            <h2>{pending ? 'Payment confirmation pending' : 'Your application is saved'}</h2>
            <p>{me.email}</p>
          </div>
          <Link href="/onboarding" className="btn small">
            Open checkout
          </Link>
        </div>
      )}
      <Stats
        area="customer"
        list={[
          ['subscriptions', subs.length, 'Current plans'],
          ['calls', d.calls.filter((c) => ['Open', 'Partial'].includes(c.status)).length, 'Live calls'],
          ['profile', me.verified ? 'Verified' : 'Unverified', 'Email status'],
          ['payments', d.payments.filter((o) => o.invoice).length, 'Receipts'],
        ]}
      />
      <section className="memberBand">
        <div>
          <small>SUBSCRIPTION</small>
          <h2>{subs[0]?.label || 'Explore programmes'}</h2>
          <p>
            {subs.length
              ? (subs[0].test ? 'Preview through ' : 'Active through ') + date(subs[0].end)
              : 'Compare plans or ask the desk a question.'}
          </p>
        </div>
        <Link className="btn white" href={subs.length ? '/customer/subscriptions' : '/pricing'}>
          {subs.length ? 'Manage plans' : 'See plans'}
          <ArrowRight />
        </Link>
      </section>
      <section className="card stack">
        <div className="spread">
          <h2>Latest research</h2>
          <Link className="textLink" href="/customer/calls">
            Call register <ArrowRight />
          </Link>
        </div>
        {d.calls.slice(0, 4).map((c) => (
          <div key={c.id} className="callRow spread">
            <div>
              <h3>
                {c.symbol} <Badge>{c.side}</Badge>
              </h3>
              <small>{service(d, c.plan)}</small>
            </div>
            <div>
              <b>
                {c.entry}–{c.high}
              </b>
              <small>Entry range</small>
            </div>
            <div>
              <b>{c.stop}</b>
              <small>Stop-loss</small>
            </div>
            <Badge>{c.status}</Badge>
            {button('Details', () => show(<CallDetail c={c} />))}
          </div>
        ))}
        {!d.calls.length && (
          <Empty>
            {d.paymentMode === 'razorpay_test'
              ? 'Preview plans include the dashboard and receipts. Live calls are currently unavailable.'
              : 'No research updates are available for your current subscription.'}
          </Empty>
        )}
      </section>
      <Messages />
    </>
  )
}

function counts(rows, key) {
  return rows.reduce((acc, r) => {
    const k = r[key]
    acc[k] = (acc[k] || 0) + 1
    return acc
  }, {})
}
function Trend() {
  const { d } = useApp()
  const days = Array.from({ length: 7 }, (_, i) => offset(i - 6)),
    values = days.map((t) => d.leads.filter((l) => day(l.at) === t).length)
  return (
    <section className="card stack">
      <div className="spread">
        <h2>New enquiries</h2>
        <small>Last 7 days</small>
      </div>
      <div className="trend">
        {days.map((dt, i) => (
          <div key={dt}>
            <b>{values[i]}</b>
            <span style={{ height: Math.round((70 * values[i]) / Math.max(...values, 1)) + '%' }} />
            <small>
              {new Date(dt).toLocaleString('en-IN', { weekday: 'short', timeZone: 'Asia/Kolkata' })}
            </small>
          </div>
        ))}
      </div>
    </section>
  )
}
function Bars({ title, values }) {
  return (
    <section className="card stack">
      <h2>{title}</h2>
      {Object.entries(values).map(([k, v]) => (
        <div key={k} className="bar">
          <div className="spread">
            <span>{k}</span>
            <b>{v}</b>
          </div>
          <div>
            <span style={{ width: (100 * v) / Math.max(1, ...Object.values(values)) + '%' }} />
          </div>
        </div>
      ))}
      {Object.keys(values).length === 0 && <Empty />}
    </section>
  )
}
function Reports() {
  const { d } = useApp(),
    m = d.metrics
  const data = [
    ['Enquiry funnel', m.leads],
    ['Lead sources', m.sources],
    ['Research calls', m.calls],
    ['Research by analyst', m.analysts],
    ['Rationale register', m.filings],
    ['Delivery status', m.messages],
    ['Subscriptions', m.subscribers],
    ['Services in use', m.plans],
    [
      'Caller assignments',
      Object.fromEntries(Object.entries(m.agents).map(([k, v]) => [person(d, k), v])),
    ],
  ]
  return (
    <>
      <section className="card spread">
        <div>
          <h2>{money(m.collections)}</h2>
          <p>
            Net collections · {m.converted} conversions · {m.overdue} overdue
          </p>
        </div>
        <button
          className="btn small"
          onClick={() =>
            sheet(
              [
                ['Report', 'Group', 'Value'],
                ['Finance', 'Net receipts', m.collections],
                ['CRM', 'Overdue', m.overdue],
                ...data.flatMap(([k, v]) => Object.entries(v).map(([s, n]) => [k, s, n])),
              ],
              'Desk-report-' + day(),
              'xlsx',
            )
          }
        >
          <FileDown />
          Export Excel
        </button>
      </section>
      <Table
        title="Activity by date"
        rows={m.breakdown}
        cols={[
          col('Date', (x) => date(x.at)),
          col('Activity', 'event', null, true),
          col('Programme', 'service', null, true),
          col('Team member', 'person', null, true),
          tag('State', 'state'),
          col('Count', 'count'),
          col('Amount (INR)', 'amount', (x, v) => (v ? money(v) : '—')),
        ]}
      />
      <div className="cards2">
        {data.map(([k, v]) => (
          <Bars key={k} title={k} values={v} />
        ))}
      </div>
    </>
  )
}
function Audit() {
  const { d } = useApp()
  return (
    <Table
      title="Activity history"
      rows={d.audit}
      cols={[
        when('Time'),
        col('Actor', 'by', null, true),
        col('Action', 'action', null, true),
        col('Record', 'detail'),
      ]}
    />
  )
}
function Website() {
  const { d, act, show } = useApp(),
    c = d.config
  function ledger(item = {}) {
    show(
      <>
        <Title tag="Public complaint disclosure" title="Monthly figures">
          Saving replaces the figures for the chosen month.
        </Title>
        <Form onSubmit={(p) => act('ledger', p)}>
          <Field
            name="month"
            label="Reporting month"
            type="month"
            max={day().slice(0, 7)}
            defaultValue={item.month}
            required
          />
          <div className="formGrid">
            {['open', 'received', 'closed', 'impersonation'].map((k, i) => (
              <Field
                key={k}
                name={k}
                label={['Opening balance', 'Received', 'Resolved', 'Impersonation cases'][i]}
                type="number"
                min="0"
                defaultValue={item[k] ?? 0}
                required
              />
            ))}
          </div>
          <Submit>Publish monthly figures</Submit>
        </Form>
      </>,
    )
  }
  return (
    <>
      <section className="card stack">
        <div className="spread">
          <h2>Public information</h2>
          <Link href="/" className="textLink">
            View website <ArrowUpRight />
          </Link>
        </div>
        <Form onSubmit={(p) => act('website', p)}>
          <div className="formGrid">
            {Object.entries({
              heading: 'Hero heading',
              emphasis: 'Highlighted heading',
              intro: 'Introduction',
              about: 'About us',
              hours: 'Office hours',
              phone: 'Contact phone',
              email: 'Public email',
              address: 'Office address',
              registration: 'Registration information',
              audit: 'Audit information',
              disclosures: 'Standard disclosures',
              escalation: 'Escalation contacts',
              grievance: 'Complaints process',
              terms: 'Terms version',
              prefix: 'Invoice prefix',
            }).map(([k, label]) => (
              <Field
                key={k}
                name={k}
                label={label}
                required
                type={k === 'email' ? 'email' : 'text'}
                area={[
                  'intro',
                  'about',
                  'address',
                  'audit',
                  'disclosures',
                  'escalation',
                  'grievance',
                ].includes(k)}
                defaultValue={c[k]}
                maxLength={
                  k === 'prefix'
                    ? 10
                    : ['heading', 'emphasis'].includes(k)
                      ? 38
                      : ['disclosures', 'escalation', 'grievance'].includes(k)
                        ? 3500
                        : 500
                }
              />
            ))}
          </div>
          <p>
            Verify registration, disclosures and office details before publishing. A new terms version
            requires fresh acknowledgement.
          </p>
          <Submit>Update website</Submit>
        </Form>
      </section>
      <Table
        rows={d.ledger}
        title="Complaint disclosures"
        dateKey={null}
        cols={['month', 'open', 'received', 'closed', 'impersonation'].map((k) => col(k, k))}
        action={(r) => button('Edit', () => ledger(r))}
      >
        <button className="btn small" onClick={() => ledger()}>
          Add month
        </button>
      </Table>
    </>
  )
}

function SettingsPanel() {
  const { d, act } = useApp()
  return (
    <div className="cards2">
      <section className="card stack">
        <h2>Launch settings</h2>
        <p>
          Customers can pay directly after accepting the terms. Only captured live payments count towards
          collections. Use Subscribers to place an individual account on hold.
        </p>
        <Form onSubmit={(p) => act('settings', p)}>
          <Tick name="pause" defaultChecked={d.config.pause}>
            Pause checkout and internal publishing
          </Tick>
          <Submit>Save controls</Submit>
        </Form>
        <h3>Service connections</h3>
        <p>Database · MySQL connected</p>
        <p>
          Checkout ·{' '}
          {d.paymentMode === 'razorpay_live'
            ? 'Razorpay Live'
            : d.paymentMode === 'razorpay_test'
              ? 'Razorpay sandbox'
              : 'Off'}
        </p>
        <p>Webhook secret · {d.webhookConfigured ? 'Configured' : 'Missing'}</p>
        <p>Email · {d.channels?.smtp ? 'Configured' : 'Needs SMTP settings'}</p>
        <p>Browser push · {d.channels?.push ? 'Configured' : 'Needs VAPID keys'}</p>
        <p>SMS · Disabled</p>
        <button className="btn secondary" onClick={() => act('run')}>
          Run reminders and message queue
        </button>
        <Link href="/admin/messages" className="textLink">
          Open delivery log
        </Link>
      </section>
      <section className="card stack">
        <h2>Desk notifications</h2>
        <p>
          Receive enquiry, complaint and follow-up alerts. Browser notifications hide customer details.
        </p>
        <PushSettings />
        <h3>Before accepting fees</h3>
        <p>
          Confirm the firm’s registration, review legal documents and connect approved verification,
          consent and payment providers.
        </p>
        <Link href="/admin/website" className="textLink">
          Review disclosures
        </Link>
      </section>
    </div>
  )
}

function DeskAlerts() {
  const { d, show } = useApp()
  return (
    <button
      className="icon"
      aria-label="Desk notifications"
      onClick={() =>
        show(
          <div className="stack">
            <Title tag="Team" title="Desk notifications">
              Your 15 most recent updates
            </Title>
            <PushSettings />
            {d.inbox.length ? (
              d.inbox.map((m) => (
                <article key={m.id}>
                  <b>{m.event}</b>
                  <p>{m.text}</p>
                  <small>{date(m.at, true)}</small>
                </article>
              ))
            ) : (
              <Empty>No updates yet.</Empty>
            )}
          </div>,
        )
      }
    >
      <Bell />
    </button>
  )
}
